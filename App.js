import { StatusBar } from 'expo-status-bar';
import { useState, useEffect, useRef } from 'react';
import {
  Alert,
  Animated,
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Dimensions,
  I18nManager,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';
import {
  collection,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  setDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from './firebase';

// Force LTR permanently regardless of phone language
if (I18nManager.isRTL) {
  I18nManager.allowRTL(false);
  I18nManager.forceRTL(false);
  Updates.reloadAsync();
}

const { width, height } = Dimensions.get('window');

const APP_NAME = "Ram's Texas Table";
const SEED_MEMBERS = ['Bentzi', 'Boaz', 'Dani', 'Igal', 'Oren', 'Rami'];
const ADMINS = ['Rami', 'Oren'];
const SUITS = ['♠', '♥', '♦', '♣'];

const ANDROID_APK_URL = 'https://YOUR_APK_LINK_HERE'; // TODO: replace with actual APK download URL after build
const IOS_WEB_URL = 'https://poker-princes.web.app';

const APP_LINKS_CONFIRM = `👆 Please confirm your attendance:\n🤖 Android: ${ANDROID_APK_URL}\n🍎 iPhone: ${IOS_WEB_URL}`;
const APP_LINKS_SNACKS = `🍽️ Select what you're bringing:\n🤖 Android: ${ANDROID_APK_URL}\n🍎 iPhone: ${IOS_WEB_URL}`;


const SNACK_ITEMS = [
  { id: 'beer',       label: 'Beer',         icon: '🍺', max: 2 },
  { id: 'wine',       label: 'Wine',         icon: '🍷', max: 2 },
  { id: 'softdrink',  label: 'Soft Drink',   icon: '🥤', max: 1 },
  { id: 'nuts',       label: 'Nuts & Seeds', icon: '🥜', max: 1 },
  { id: 'watermelon', label: 'Watermelon',   icon: '🍉', max: 1 },
  { id: 'pizza',      label: 'Pizza',        icon: '🍕', max: 1 },
  { id: 'chocolate',  label: 'Chocolate',    icon: '🍫', max: 1 },
  { id: 'other',      label: 'Other',        icon: '✏️', max: 1 },
];

function FallingCard({ delay, xPos }) {
  const translateY = useRef(new Animated.Value(-100)).current;
  const suit = useRef(SUITS[Math.floor(Math.random() * SUITS.length)]).current;
  const isRed = suit === '♥' || suit === '♦';

  useEffect(() => {
    const animate = () => {
      translateY.setValue(-100);
      Animated.timing(translateY, {
        toValue: height + 100,
        duration: 4000 + Math.random() * 3000,
        delay,
        useNativeDriver: true,
      }).start(() => animate());
    };
    animate();
  }, []);

  return (
    <Animated.View style={[styles.fallingCard, { left: xPos, transform: [{ translateY }] }]}>
      <Text style={{ fontSize: 22, color: isRed ? '#ef4444' : '#1e293b' }}>{suit}</Text>
    </Animated.View>
  );
}

const CARD_POSITIONS = [...Array(8)].map((_, i) => ({
  xPos: i * (width / 8),
  delay: i * 700,
}));

const FallingCards = () => (
  <>
    {CARD_POSITIONS.map((pos, i) => (
      <FallingCard key={i} delay={pos.delay} xPos={pos.xPos} />
    ))}
  </>
);

const sendWhatsApp = (message) => {
  const url = `https://wa.me/?text=${encodeURIComponent(message)}`;
  Linking.openURL(url).catch(() =>
    Alert.alert('WhatsApp not found', 'Please make sure WhatsApp is installed.')
  );
};

const formatDateEnglish = (d) => {
  const date = d?.toDate ? d.toDate() : new Date(d);
  return date.toLocaleDateString('en-US', {
    weekday: 'short', year: 'numeric', month: 'short', day: 'numeric',
  });
};

const cleanName = (t) => t.trim().replace(/\s+/g, ' ').replace(/\s*\(admin\)\s*$/i, '');
const displayName = (n) => (ADMINS.includes(n) ? `${n} (admin)` : n);
const ROYAL = ['A', 'K', 'Q', 'J', '10'];
function RoyalFlush() {
  return (
    <View style={styles.royalRow}>
      {ROYAL.map((r, i) => (
        <View key={r} style={[styles.royalCard, { transform: [{ rotate: `${(i - 2) * 5}deg` }] }]}>
          <Text style={styles.royalRank}>{r}</Text>
          <Text style={styles.royalSuit}>♠</Text>
        </View>
      ))}
    </View>
  );
}

const shouldAutoClose = (gameDate, status) => {
  const date = gameDate?.toDate ? gameDate.toDate() : new Date(gameDate);
  const closeTime = new Date(date);
  closeTime.setDate(closeTime.getDate() + 1);
  closeTime.setHours(6, 0, 0, 0);
  return new Date() >= closeTime;
};

export default function App() {
  const [screen, setScreen] = useState('schedule');
  const [savedName, setSavedName] = useState(null);
  const [nameInput, setNameInput] = useState('');
  const [memberDocs, setMemberDocs] = useState([]);
  const [activeGame, setActiveGame] = useState(null);
  const [games, setGames] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);

  const [gameDate, setGameDate] = useState(() => {
    const now = new Date();
    const lastTime = 21 * 60 + 30;
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    if (nowMinutes >= lastTime) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      return tomorrow;
    }
    return now;
  });
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [selectedTime, setSelectedTime] = useState('20:00');
  const [selectedHost, setSelectedHost] = useState('My Place');

  const [exchangeRate, setExchangeRate] = useState(20);
  const [blinds, setBlinds] = useState('5/10');
  const [rebuy, setRebuy] = useState(50);
  const [lastRebuy, setLastRebuy] = useState('00:30');

  const [otherText, setOtherText] = useState('');
  const [payboxLink, setPayboxLink] = useState('');
  const [savedSnackMessage, setSavedSnackMessage] = useState('');

  const [feedbackRating, setFeedbackRating] = useState(0);
  const [feedbackComment, setFeedbackComment] = useState('');

  const [selectedGames, setSelectedGames] = useState(new Set());
  const [selectedFeedbacks, setSelectedFeedbacks] = useState(new Set());

  const MEMBERS = (() => {
    const seen = new Set();
    const out = [];
    [...SEED_MEMBERS, ...memberDocs].forEach((n) => {
      const k = n.toLowerCase();
      if (!seen.has(k)) { seen.add(k); out.push(n); }
    });
    return out.sort((a, b) => a.localeCompare(b));
  })();
  const isAdmin = ADMINS.includes(savedName);

  useEffect(() => {
    AsyncStorage.getItem('userName').then((name) => {
      if (name) setSavedName(name);
    });
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'games'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, (snapshot) => {
      const all = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      setGames(all);
      const live = all.find((g) => g.status === 'pending' || g.status === 'confirmed' || g.status === 'finalized');
      if (live && shouldAutoClose(live.date, live.status)) {
        updateDoc(doc(db, 'games', live.id), { status: 'completed' });
        setActiveGame(null);
      } else {
        setActiveGame(live || null);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'members'), (snapshot) => {
      setMemberDocs(snapshot.docs.map((d) => d.data().name).filter(Boolean));
    });
    return unsub;
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'feedbacks'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, (snapshot) => {
      const all = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      setFeedbacks(all);
    });
    return unsub;
  }, []);

  const saveName = async (name) => {
    await AsyncStorage.setItem('userName', name);
    setSavedName(name);
  };

  const addNewMember = async () => {
    const name = cleanName(nameInput);
    if (name.length < 2) { Alert.alert('Name too short', 'Please enter your name.'); return; }
    const existing = MEMBERS.find((m) => m.toLowerCase() === name.toLowerCase());
    if (existing) {
      Alert.alert('Name already exists', `"${existing}" is already in the list. Please select it from the list.`);
      return;
    }
    try {
      await setDoc(doc(db, 'members', encodeURIComponent(name.toLowerCase())), { name, createdAt: serverTimestamp() });
      await saveName(name);
    } catch (e) {
      Alert.alert('Error', 'Could not add your name. Please try again.');
    }
  };

  const getAvailableTimes = (date) => {
    const isToday = date.toDateString() === new Date().toDateString();
    return ['20:00', '20:30', '21:00', '21:30'].filter((time) => {
      if (!isToday) return true;
      const [h, m] = time.split(':').map(Number);
      const now = new Date();
      return h > now.getHours() || (h === now.getHours() && m > now.getMinutes());
    });
  };

  const onDateChange = (event, selected) => {
    setShowDatePicker(Platform.OS === 'ios');
    if (event.type === 'set' && selected) {
      const next = new Date(selected);
      setGameDate(next);
      const available = getAvailableTimes(next);
      if (available.length > 0) setSelectedTime(available[0]);
    }
  };

  const createGame = () => {

    const available = getAvailableTimes(gameDate);
    if (available.length === 0) {
      Alert.alert('No time available', 'Please select a future date.');
      return;
    }
    if (!available.includes(selectedTime)) {
      Alert.alert('Invalid time', 'Please select a valid time.');
      return;
    }
    setScreen('details');
  };

  const confirmAndSaveGame = async () => {
    try {
      const hostText = selectedHost === 'My Place' ? `${savedName}'s place` : `${selectedHost}'s place`;

      const hasChanges = !activeGame ||
        activeGame.exchangeRate !== exchangeRate ||
        activeGame.blinds !== blinds ||
        activeGame.rebuy !== rebuy ||
        activeGame.lastRebuy !== lastRebuy ||
        activeGame.time !== selectedTime ||
        activeGame.host !== hostText ||
        new Date(activeGame.date).toDateString() !== gameDate.toDateString();

      if (activeGame && !hasChanges) {
        setScreen('rsvp');
        return;
      }

      const gameData = {
        createdBy: savedName,
        date: gameDate.toISOString(),
        time: selectedTime,
        host: hostText,
        exchangeRate,
        blinds,
        rebuy,
        lastRebuy,
        status: 'pending',
        rsvps: { [savedName]: true },
        snacks: {},
        createdAt: serverTimestamp(),
      };

      if (activeGame && hasChanges) {
        await updateDoc(doc(db, 'games', activeGame.id), {
          date: gameDate.toISOString(),
          time: selectedTime,
          host: hostText,
          exchangeRate,
          blinds,
          rebuy,
          lastRebuy,
        });
      } else {
        await addDoc(collection(db, 'games'), gameData);
      }

      const isUpdate = activeGame && hasChanges;
      const msg = isUpdate
        ? `✏️ Poker Night Update!\n\n` +
          `Updated by: ${savedName}\n` +
          `📅 Date: ${formatDateEnglish(gameDate)}\n` +
          `⏰ Time: ${selectedTime}\n` +
          `🏠 Location: ${hostText}\n\n` +
          `🎮 Game Details:\n` +
          `💰 Exchange Rate: 1 NIS = ${exchangeRate} chips\n` +
          `🎯 Blinds: ${blinds}\n` +
          `🔄 Rebuy: ${rebuy} NIS\n` +
          `⏰ Last Rebuy: ${lastRebuy}\n\n` +
          `${APP_LINKS_CONFIRM}`
        : `🃏 Ram's Texas Table Night!\n\n` +
          `Organized by: ${savedName}\n` +
          `📅 Date: ${formatDateEnglish(gameDate)}\n` +
          `⏰ Time: ${selectedTime}\n` +
          `🏠 Location: ${hostText}\n\n` +
          `🎮 Game Details:\n` +
          `💰 Exchange Rate: 1 NIS = ${exchangeRate} chips\n` +
          `🎯 Blinds: ${blinds}\n` +
          `🔄 Rebuy: ${rebuy} NIS\n` +
          `⏰ Last Rebuy: ${lastRebuy}\n\n` +
          `${APP_LINKS_CONFIRM}`;
      if (isUpdate) {
        setScreen('rsvp');
        Alert.alert('Notify Group?', 'Do you want to send the update to the WhatsApp group?', [
          { text: 'No' },
          { text: 'Yes', onPress: () => sendWhatsApp(msg) },
        ]);
      } else {
        sendWhatsApp(msg);
        setTimeout(() => setScreen('rsvp'), 500);
      }
    } catch (e) {
      const detail = e?.code === 'permission-denied'
        ? 'Database access was denied (Firestore security rules may have expired). Ask Rami to check the Firebase console.'
        : (e?.message || 'Please try again.');
      Alert.alert('Error', `Could not save game.\n${detail}`);
      console.error(e);
    }
  };

  const submitRsvp = async (answer) => {
    if (!activeGame) return;
    if (activeGame.rsvps?.[savedName] === answer) return;
    try {
      const gameRef = doc(db, 'games', activeGame.id);
      const updatedRsvps = { ...activeGame.rsvps, [savedName]: answer };
      await updateDoc(gameRef, { rsvps: updatedRsvps });
      let msg = `${savedName}: ${answer ? "✅ I'm in!" : "❌ Can't make it"} (Poker Night ${formatDateEnglish(activeGame.date)})`;
      sendWhatsApp(msg);
    } catch (e) {
      Alert.alert('Error', 'Could not save your RSVP.');
    }
  };

  const cancelGame = async () => {
    if (!activeGame || !isAdmin) return;
    Alert.alert('Cancel Game', 'Are you sure?', [
      { text: 'No' },
      {
        text: 'Yes, Cancel', style: 'destructive',
        onPress: async () => {
          await updateDoc(doc(db, 'games', activeGame.id), { status: 'cancelled' });
          sendWhatsApp(`❌ Poker Night on ${formatDateEnglish(activeGame.date)} has been cancelled.`);
          setActiveGame(null);
          setScreen('schedule');
        },
      },
    ]);
  };

  const forceConfirm = async () => {
    if (!activeGame || !(isAdmin || activeGame.createdBy === savedName)) return;
    await updateDoc(doc(db, 'games', activeGame.id), { status: 'confirmed' });
    sendWhatsApp(
      `🎉 Poker Night is ON! (confirmed by organizer)\n📅 ${formatDateEnglish(activeGame.date)} at ${activeGame.time}\n🏠 ${activeGame.host}\n\n` +
      `${APP_LINKS_SNACKS}`
    );
  };

  const claimSnack = async (itemId, itemLabel) => {
    if (!activeGame) return;
    const currentSnacks = activeGame.snacks || {};
    const current = currentSnacks[itemId];
    const item = SNACK_ITEMS.find((s) => s.id === itemId);
    const claimants = Array.isArray(current) ? current : current ? [current] : [];

    if (claimants.includes(savedName)) {
      const updated = claimants.filter((n) => n !== savedName);
      const newSnacks = { ...currentSnacks, [itemId]: item.max > 1 ? updated : null };
      await updateDoc(doc(db, 'games', activeGame.id), { snacks: newSnacks });
      return;
    }
    if (claimants.length >= item.max) {
      Alert.alert('Already taken!', `${itemLabel} has already been claimed.`);
      return;
    }
    const updated = item.max > 1 ? [...claimants, savedName] : savedName;
    const newSnacks = { ...currentSnacks, [itemId]: updated };
    await updateDoc(doc(db, 'games', activeGame.id), { snacks: newSnacks });
  };

  const saveOtherText = async () => {
    if (!activeGame || !otherText.trim()) return;
    const currentSnacks = activeGame.snacks || {};
    const newSnacks = { ...currentSnacks, other: savedName };
    await updateDoc(doc(db, 'games', activeGame.id), { snacks: newSnacks, otherText: otherText.trim() });
  };

  const sendDoneSnacks = () => {
    const myItems = SNACK_ITEMS.filter((item) => getSnackClaimants(item.id).includes(savedName));
    if (myItems.length === 0) {
      Alert.alert('Nothing selected', 'Please select at least one item.');
      return;
    }
    const itemsList = myItems
      .map((item) => {
        if (item.id === 'other') return `✏️ ${otherText || 'Something'}`;
        return `${item.icon} ${item.label}`;
      })
      .join(' & ');
    const whatsappMsg = `${savedName}: I'm bringing ${itemsList}! 🃏`;
    setSavedSnackMessage(whatsappMsg);

    setScreen('feedback');
  };

  const submitFeedback = async () => {
    if (feedbackRating === 0) {
      Alert.alert('Please select a rating');
      return;
    }
    try {
      await addDoc(collection(db, 'feedbacks'), {
        member: savedName,
        rating: feedbackRating,
        comment: feedbackComment.trim(),
        status: 'new',
        createdAt: serverTimestamp(),
      });
      setFeedbackRating(0);
      setFeedbackComment('');
      sendWhatsApp(savedSnackMessage);
      Alert.alert('Thank you!', 'Your feedback has been submitted.');
      setScreen('snacks');
    } catch (e) {
      Alert.alert('Error', 'Could not submit feedback.');
    }
  };

  const updateFeedbackStatus = async (feedbackId, status) => {
    await updateDoc(doc(db, 'feedbacks', feedbackId), { status });
  };

  const finalizeSnacks = async () => {
    if (!activeGame) return;
    Alert.alert('Finalize Snacks', 'This will close the game and send the final summary.', [
      { text: 'Cancel' },
      {
        text: 'Yes, Finalize',
        onPress: async () => {
          const attending = Object.entries(activeGame.rsvps || {}).filter(([, v]) => v).map(([k]) => k).join(', ');
          const snackLines = SNACK_ITEMS.map((item) => {
            const val = activeGame.snacks?.[item.id];
            if (!val || (Array.isArray(val) && val.length === 0)) return null;
            const who = Array.isArray(val) ? val.join(' & ') : val;
            const label = item.id === 'other' ? (activeGame.otherText || 'Other') : item.label;
            return `${item.icon} ${label}: ${who}`;
          }).filter(Boolean).join('\n');
          const msg =
            `🃏 Ram's Texas Table Night — Final Details\n\n` +
            `📅 ${formatDateEnglish(activeGame.date)} at ${activeGame.time}\n` +
            `🏠 ${activeGame.host}\n\n` +
            `🎮 Game Rules:\n` +
            `💰 Exchange Rate: 1 NIS = ${activeGame.exchangeRate} chips\n` +
            `🎯 Blinds: ${activeGame.blinds}\n` +
            `🔄 Rebuy: ${activeGame.rebuy} NIS\n` +
            `⏰ Last Rebuy: ${activeGame.lastRebuy}\n\n` +
            `👥 Attending: ${attending}\n\n` +
            `🍕 Who's Bringing What:\n${snackLines}` +
            (payboxLink ? `\n\n💰 Paybox: ${payboxLink}` : '') +
            `\n\nSee you at the table! 🎰`;
          await updateDoc(doc(db, 'games', activeGame.id), { status: 'finalized' });
          setActiveGame(null);
          sendWhatsApp(msg);
          setScreen('schedule');
        },
      },
    ]);
  };

  const clearHistory = async () => {
    if (!isAdmin) return;
    Alert.alert('Clear History', 'Are you sure? This will permanently delete all past games.', [
      { text: 'Cancel' },
      {
        text: 'Yes, Clear', style: 'destructive',
        onPress: async () => {
          const pastGames = games.filter((g) => g.status === 'completed' || g.status === 'cancelled');
          await Promise.all(pastGames.map((g) => updateDoc(doc(db, 'games', g.id), { status: 'archived' })));
        },
      },
    ]);
  };


  const toggleGameSelection = (id) => {
    setSelectedGames((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const deleteSelectedGames = () => {
    if (selectedGames.size === 0) return;
    Alert.alert('Delete Games', `Delete ${selectedGames.size} game(s)? This cannot be undone.`, [
      { text: 'Cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          await Promise.all([...selectedGames].map((id) => deleteDoc(doc(db, 'games', id))));
          setSelectedGames(new Set());
        },
      },
    ]);
  };

  const toggleFeedbackSelection = (id) => {
    setSelectedFeedbacks((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const deleteSelectedFeedbacks = () => {
    if (selectedFeedbacks.size === 0) return;
    Alert.alert('Delete Feedbacks', `Delete ${selectedFeedbacks.size} feedback(s)? This cannot be undone.`, [
      { text: 'Cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          await Promise.all([...selectedFeedbacks].map((id) => deleteDoc(doc(db, 'feedbacks', id))));
          setSelectedFeedbacks(new Set());
        },
      },
    ]);
  };

  const editGame = () => {
    if (!activeGame) return;
    // Pre-populate schedule state from existing game
    const date = activeGame.date?.toDate ? activeGame.date.toDate() : new Date(activeGame.date);
    setGameDate(date);
    setSelectedTime(activeGame.time || '20:00');
    const hostText = activeGame.host || '';
    if (hostText === `${savedName}'s place`) {
      setSelectedHost('My Place');
    } else {
      const member = MEMBERS.find((m) => hostText === `${m}'s place`);
      setSelectedHost(member || 'TBD');
    }
    setExchangeRate(activeGame.exchangeRate || 20);
    setBlinds(activeGame.blinds || '5/10');
    setRebuy(activeGame.rebuy || 50);
    setLastRebuy(activeGame.lastRebuy || '00:30');
    setScreen('schedule');
  };

  const finishGame = async () => {
    if (!activeGame || !isAdmin) return;
    Alert.alert('Finish Game', 'Are you sure the game is over?', [
      { text: 'Cancel' },
      {
        text: 'Yes, Finish', style: 'destructive',
        onPress: async () => {
          await updateDoc(doc(db, 'games', activeGame.id), { status: 'completed' });
          setActiveGame(null);
          sendWhatsApp(`🏆 Poker Night is over! Thanks for playing guys! 🃏`);
          setScreen('schedule');
        },
      },
    ]);
  };

    const getSnackClaimants = (itemId) => {
    const val = activeGame?.snacks?.[itemId];
    if (!val) return [];
    return Array.isArray(val) ? val : [val];
  };

  const myRsvp = activeGame?.rsvps?.[savedName];
  const isConfirmedAttendee = myRsvp === true;
  const isGameCreator = activeGame?.createdBy === savedName;
  const isOrganizerOrAdmin = isGameCreator || isAdmin;
  const acceptCount = Object.values(activeGame?.rsvps || {}).filter(Boolean).length;
  const declineCount = Object.values(activeGame?.rsvps || {}).filter((v) => v === false).length;

  if (!savedName) {
    return (
      <View style={styles.container}>
        <FallingCards />
        <Text style={styles.title}>{APP_NAME}</Text>
        <RoyalFlush />
        <Text style={styles.subtitle}>Who are you?</Text>
        <View style={styles.card}>
          <Text style={styles.label}>Search or add your name</Text>
          <TextInput
            style={styles.input}
            placeholder="Type your name..."
            placeholderTextColor="#64748b"
            value={nameInput}
            onChangeText={setNameInput}
            autoCapitalize="words"
          />
          <ScrollView style={styles.nameList} keyboardShouldPersistTaps="handled">
            {MEMBERS.filter((m) => m.toLowerCase().includes(cleanName(nameInput).toLowerCase())).map((name) => (
              <Pressable key={name} style={styles.nameListItem} onPress={() => saveName(name)}>
                <Text style={styles.nameListText}>{displayName(name)}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {cleanName(nameInput).length > 0 && !MEMBERS.some((m) => m.toLowerCase() === cleanName(nameInput).toLowerCase()) && (
            <Pressable style={styles.confirmBtn} onPress={addNewMember}>
              <Text style={styles.confirmBtnText}>{`➕ I'm new — add "${cleanName(nameInput)}"`}</Text>
            </Pressable>
          )}
        </View>
        <StatusBar style="auto" />
      </View>
    );
  }

  if (screen === 'schedule') {
    const availableTimes = getAvailableTimes(gameDate);
    return (
      <View style={styles.container}>
        <FallingCards />
        <Text style={styles.title}>{APP_NAME}</Text>
        <Text style={styles.subtitle}>{`Hey ${savedName} 👋`}</Text>
        <RoyalFlush />
        {activeGame && (
          <Pressable style={styles.activeBanner} onPress={() => setScreen('rsvp')}>
            <Text style={styles.activeBannerText}>
              {activeGame.status === 'confirmed' || activeGame.status === 'finalized' ? '🎉' : '⏳'}{` Active game: ${formatDateEnglish(activeGame.date)} — tap to view`}
            </Text>
          </Pressable>
        )}
        <ScrollView style={{ width: '100%' }} contentContainerStyle={{ paddingBottom: 40 }}>
          <View style={styles.card}>
            {activeGame && !isOrganizerOrAdmin && (
              <Text style={styles.infoMsg}>⏳ A game is already scheduled. Tap the banner above to view details.</Text>
            )}
            {(!activeGame || isOrganizerOrAdmin) && (
              <>
            <Text style={styles.label}>Date</Text>
            <Pressable style={styles.pickerBtn} onPress={() => setShowDatePicker(true)}>
              <Text style={styles.pickerBtnText}>{formatDateEnglish(gameDate)}</Text>
            </Pressable>
            <Text style={styles.label}>Time</Text>
            {availableTimes.length === 0 ? (
              <Text style={styles.noTimesText}>No times available today — please select another date.</Text>
            ) : (
              <View style={styles.optionRow}>
                {availableTimes.map((time) => (
                  <Pressable key={time} style={[styles.optionBtn, selectedTime === time && styles.optionBtnActive]} onPress={() => setSelectedTime(time)}>
                    <Text style={[styles.optionText, selectedTime === time && styles.optionTextActive]}>{time}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            <Text style={styles.label}>Hosting</Text>
            <View style={styles.hostRow}>
              {['My Place', ...MEMBERS.filter(m => m !== savedName), 'TBD'].map((host) => (
                <Pressable key={host} style={[styles.hostBtn, selectedHost === host && styles.optionBtnActive]} onPress={() => setSelectedHost(host)}>
                  <Text style={[styles.optionText, selectedHost === host && styles.optionTextActive]}>{host}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable style={styles.confirmBtn} onPress={createGame}>
              <Text style={styles.confirmBtnText}>Next → Game Details</Text>
            </Pressable>
              </>
            )}
            <Pressable style={styles.historyBtn} onPress={() => setScreen('history')}>
              <Text style={styles.confirmBtnText}>📜 Game History</Text>
            </Pressable>
            {isAdmin && (
              <Pressable style={styles.feedbackAdminBtn} onPress={() => setScreen('feedbackAdmin')}>
                <Text style={styles.confirmBtnText}>💬 View Feedbacks</Text>
              </Pressable>
            )}
          </View>
        </ScrollView>
        {showDatePicker && (
          <DateTimePicker value={gameDate} mode="date" display={Platform.OS === 'ios' ? 'inline' : 'default'} minimumDate={new Date()} onChange={onDateChange}/>
        )}
        <StatusBar style="auto" />
      </View>
    );
  }

  if (screen === 'details') {
    return (
      <View style={styles.container}>
        <FallingCards />
        <Text style={styles.title}>{APP_NAME}</Text>
        <Text style={styles.subtitle}>Game Details</Text>
        <ScrollView style={{ width: '100%' }} contentContainerStyle={{ paddingBottom: 40 }}>
          <View style={styles.card}>
            <Text style={styles.label}>Exchange Rate (1 NIS = X chips)</Text>
            <View style={styles.optionRow}>
              {[10, 20, 40].map((val) => (
                <Pressable key={val} style={[styles.optionBtn, exchangeRate === val && styles.optionBtnActive]} onPress={() => setExchangeRate(val)}>
                  <Text style={[styles.optionText, exchangeRate === val && styles.optionTextActive]}>{val}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.label}>Blinds (S/B)</Text>
            <View style={styles.optionRow}>
              {['5/10', '10/20', '20/40'].map((val) => (
                <Pressable key={val} style={[styles.optionBtn, blinds === val && styles.optionBtnActive]} onPress={() => setBlinds(val)}>
                  <Text style={[styles.optionText, blinds === val && styles.optionTextActive]}>{val}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.label}>Rebuy (NIS)</Text>
            <View style={styles.optionRow}>
              {[25, 50, 100].map((val) => (
                <Pressable key={val} style={[styles.optionBtn, rebuy === val && styles.optionBtnActive]} onPress={() => setRebuy(val)}>
                  <Text style={[styles.optionText, rebuy === val && styles.optionTextActive]}>{val}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.label}>Last Rebuy Time</Text>
            <View style={styles.optionRow}>
              {['00:00', '00:30', '01:00'].map((val) => (
                <Pressable key={val} style={[styles.optionBtn, lastRebuy === val && styles.optionBtnActive]} onPress={() => setLastRebuy(val)}>
                  <Text style={[styles.optionText, lastRebuy === val && styles.optionTextActive]}>{val}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable style={styles.backBtn} onPress={() => setScreen('schedule')}>
              <Text style={styles.confirmBtnText}>← Back</Text>
            </Pressable>
            <Pressable style={styles.shareBtn} onPress={confirmAndSaveGame}>
              <Text style={styles.confirmBtnText}>{activeGame ? '💾 Save Changes' : '📤 Send Invite & Save'}</Text>
            </Pressable>
          </View>
        </ScrollView>
        <StatusBar style="auto" />
      </View>
    );
  }

  if (screen === 'rsvp') {
    return (
      <View style={styles.container}>
        <FallingCards />
        <Text style={styles.title}>{APP_NAME}</Text>
        <Text style={styles.subtitle}>Are you in? 🃏</Text>
        <ScrollView style={{ width: '100%' }} contentContainerStyle={{ paddingBottom: 40 }}>
          <View style={styles.card}>
            {activeGame && (
              <>
                <Text style={styles.gameInfoText}>{`📅 ${formatDateEnglish(activeGame.date)} at ${activeGame.time}`}</Text>
                <Text style={styles.gameInfoText}>{`🏠 ${activeGame.host}`}</Text>
                <Text style={styles.gameInfoText}>{`🎮 Blinds: ${activeGame.blinds} | Rebuy: ${activeGame.rebuy} NIS`}</Text>
                {!isGameCreator && (
                  <>
                    <Text style={styles.label}>Please Confirm</Text>
                    <View style={styles.rsvpRow}>
                      <Pressable style={[styles.rsvpBtn, myRsvp === true && styles.rsvpActive]} onPress={() => submitRsvp(true)}>
                        <Text style={styles.rsvpBtnText}>{"✅  I'm In"}</Text>
                      </Pressable>
                      <Pressable style={[styles.rsvpBtn, myRsvp === false && styles.rsvpActive]} onPress={() => submitRsvp(false)}>
                        <Text style={styles.rsvpBtnText}>{"❌  I'm Out"}</Text>
                      </Pressable>
                    </View>
                  </>
                )}
                {isGameCreator && (
                  <Text style={styles.creatorNote}>{"👑 You created this game — you're automatically in!"}</Text>
                )}
                <Text style={styles.label}>Responses</Text>
                {MEMBERS.map((name) => {
                  const r = activeGame.rsvps?.[name];
                  return (
                    <View key={name} style={styles.memberRsvpRow}>
                      <Text style={styles.memberRsvpName}>{name}</Text>
                      <Text style={styles.memberRsvpStatus}>{r === true ? '✅' : r === false ? '❌' : '⏳'}</Text>
                    </View>
                  );
                })}
                <Text style={styles.tally}>{`✅ ${acceptCount} in · ❌ ${declineCount} out · ⏳ ${MEMBERS.length - acceptCount - declineCount} pending`}</Text>
                {activeGame?.status === 'confirmed' && (
                  <Text style={styles.confirmedBadge}>🎉 Game Confirmed!</Text>
                )}
                {isOrganizerOrAdmin && activeGame?.status === 'pending' && (
                  <Pressable style={styles.adminBtn} onPress={forceConfirm}>
                    <Text style={styles.confirmBtnText}>✅ Confirm Game</Text>
                  </Pressable>
                )}
                {isAdmin && (
                  <>
                    <Text style={styles.label}>Admin Controls</Text>
                    <Pressable style={styles.cancelBtn} onPress={cancelGame}>
                      <Text style={styles.confirmBtnText}>🚫 Cancel Game</Text>
                    </Pressable>
                  </>
                )}
                {isOrganizerOrAdmin && activeGame?.status !== 'completed' && activeGame?.status !== 'cancelled' && (
                  <Pressable style={styles.editGameBtn} onPress={editGame}>
                    <Text style={styles.confirmBtnText}>✏️ Edit Game Details</Text>
                  </Pressable>
                )}
                {(activeGame?.status === 'confirmed' || activeGame?.status === 'finalized') && (
                  <Pressable style={styles.confirmBtn} onPress={() => setScreen('snacks')}>
                    <Text style={styles.confirmBtnText}>🍕 What Are You Bringing?</Text>
                  </Pressable>
                )}
              </>
            )}
          </View>
        </ScrollView>
        <Pressable style={styles.backBtn2} onPress={() => setScreen('schedule')}>
          <Text style={styles.confirmBtnText}>← Back</Text>
        </Pressable>
        <StatusBar style="auto" />
      </View>
    );
  }

  if (screen === 'snacks') {
    return (
      <View style={styles.container}>
        <FallingCards />
        <Text style={styles.title}>{APP_NAME}</Text>
        <Text style={styles.subtitle}>{"Who's Bringing What? 🍕"}</Text>
        <ScrollView style={{ width: '100%' }} contentContainerStyle={{ paddingBottom: 40 }}>
          <View style={styles.card}>
            {SNACK_ITEMS.map((item) => {
              const claimants = getSnackClaimants(item.id);
              const isMine = claimants.includes(savedName);
              const isFull = claimants.length >= item.max && !isMine;
              const canSelect = isConfirmedAttendee && !isFull;
              return (
                <View key={item.id}>
                  <Pressable
                    style={[styles.snackRow, isMine && styles.snackRowMine, isFull && styles.snackRowFull]}
                    onPress={() => {
                      if (!isConfirmedAttendee) { Alert.alert('Please confirm first', 'You need to confirm attendance before claiming an item.'); return; }
                      if (canSelect || isMine) claimSnack(item.id, item.label);
                    }}
                  >
                    <Text style={styles.snackIcon}>{item.icon}</Text>
                    <View style={styles.snackInfo}>
                      <Text style={styles.snackLabel}>{item.label}</Text>
                      {claimants.length > 0 && <Text style={styles.snackClaimants}>{claimants.join(' & ')}</Text>}
                    </View>
                    <Text style={[styles.snackStatus, canSelect && !isMine && styles.snackStatusAvailable]}>
                      {isMine ? '✅' : isFull ? '🔒' : canSelect ? '＋' : '👁'}
                    </Text>
                  </Pressable>
                  {item.id === 'other' && isMine && (
                    <View style={styles.otherContainer}>
                      <TextInput style={styles.otherInput} placeholder="What are you bringing?" placeholderTextColor="#64748b" value={otherText} onChangeText={setOtherText} onBlur={saveOtherText}/>
                    </View>
                  )}
                </View>
              );
            })}
            {isConfirmedAttendee && (
              <Pressable style={styles.doneBtn} onPress={sendDoneSnacks}>
                <Text style={styles.confirmBtnText}>✅ Done — Send to Group</Text>
              </Pressable>
            )}
            {isOrganizerOrAdmin && (
              <>
                <Text style={styles.label}>Paybox Link (optional)</Text>
                <TextInput style={styles.input} placeholder="https://payboxapp.page.link/..." placeholderTextColor="#64748b" value={payboxLink} onChangeText={setPayboxLink}/>
                {activeGame?.status !== 'finalized' && (
                  <Pressable style={styles.finalizeBtn} onPress={finalizeSnacks}>
                    <Text style={styles.confirmBtnText}>🏁 Finalize & Send Summary</Text>
                  </Pressable>
                )}
                {activeGame?.status === 'finalized' && (
                  <Pressable style={styles.finishGameBtn} onPress={finishGame}>
                    <Text style={styles.confirmBtnText}>🏆 Finish Game</Text>
                  </Pressable>
                )}
              </>
            )}
          </View>
        </ScrollView>
        <Pressable style={styles.backBtn2} onPress={() => setScreen('rsvp')}>
          <Text style={styles.confirmBtnText}>← Back</Text>
        </Pressable>
        <StatusBar style="auto" />
      </View>
    );
  }

  if (screen === 'feedback') {
    return (
      <View style={styles.container}>
        <FallingCards />
        <Text style={styles.title}>{APP_NAME}</Text>
        <Text style={styles.subtitle}>Your Feedback ⭐</Text>
        <ScrollView style={{ width: '100%' }} contentContainerStyle={{ paddingBottom: 40 }}>
          <View style={styles.card}>
            <Text style={styles.label}>Rate the app</Text>
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <Pressable key={star} onPress={() => setFeedbackRating(star)}>
                  <Text style={[styles.star, feedbackRating >= star && styles.starActive]}>★</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.label}>What should be improved? (optional)</Text>
            <TextInput style={[styles.input, { height: 100, textAlignVertical: 'top' }]} placeholder="Write your suggestion..." placeholderTextColor="#64748b" value={feedbackComment} onChangeText={setFeedbackComment} multiline/>
            <Pressable
              style={[styles.confirmBtn, feedbackRating === 0 && styles.disabledBtn]}
              onPress={feedbackRating === 0 ? undefined : submitFeedback}
            >
              <Text style={styles.confirmBtnText}>📤 Submit Feedback</Text>
            </Pressable>
            <Pressable style={styles.backBtn} onPress={() => { sendWhatsApp(savedSnackMessage); setScreen('snacks'); }}>
              <Text style={styles.confirmBtnText}>← Skip</Text>
            </Pressable>
          </View>
        </ScrollView>
        <StatusBar style="auto" />
      </View>
    );
  }

  if (screen === 'feedbackAdmin') {
    const newFeedbacks = feedbacks.filter((f) => f.status === 'new');
    const fixFeedbacks = feedbacks.filter((f) => f.status === 'fix');
    const ignoredFeedbacks = feedbacks.filter((f) => f.status === 'ignore');
    const allFeedbacksSelected = feedbacks.length > 0 && feedbacks.every((f) => selectedFeedbacks.has(f.id));
    const FeedbackCard = ({ feedback }) => {
      const isSel = selectedFeedbacks.has(feedback.id);
      return (
        <Pressable onPress={() => toggleFeedbackSelection(feedback.id)} style={[styles.feedbackCard, isSel && styles.cardSelected]}>
          <View style={styles.feedbackHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, direction: 'ltr' }}>
              <Text style={styles.checkboxIcon}>{isSel ? '☑' : '☐'}</Text>
              <Text style={styles.feedbackMember}>{feedback.member}</Text>
            </View>
            <Text style={styles.feedbackStars}>{'★'.repeat(feedback.rating)}{'☆'.repeat(5 - feedback.rating)}</Text>
          </View>
          {feedback.comment ? <Text style={styles.feedbackComment}>{feedback.comment}</Text> : null}
          <Text style={styles.feedbackStatus}>Status: {feedback.status}</Text>
          <View style={styles.feedbackActions}>
            <Pressable style={styles.fixBtn} onPress={() => updateFeedbackStatus(feedback.id, 'fix')}>
              <Text style={styles.feedbackBtnText}>🔧 Fix</Text>
            </Pressable>
            <Pressable style={styles.ignoreBtn} onPress={() => updateFeedbackStatus(feedback.id, 'ignore')}>
              <Text style={styles.feedbackBtnText}>🚫 Ignore</Text>
            </Pressable>
          </View>
        </Pressable>
      );
    };
    return (
      <View style={styles.container}>
        <FallingCards />
        <Text style={styles.title}>{APP_NAME}</Text>
        <Text style={styles.subtitle}>💬 Feedbacks</Text>
        {feedbacks.length > 0 && (
          <View style={styles.selectionToolbar}>
            <Pressable
              style={styles.selectAllBtn}
              onPress={() => {
                if (allFeedbacksSelected) setSelectedFeedbacks(new Set());
                else setSelectedFeedbacks(new Set(feedbacks.map((f) => f.id)));
              }}
            >
              <Text style={styles.selectAllBtnText}>{allFeedbacksSelected ? '☑ Deselect All' : '☐ Select All'}</Text>
            </Pressable>
            {selectedFeedbacks.size > 0 && (
              <Pressable style={styles.deleteSelectedBtn} onPress={deleteSelectedFeedbacks}>
                <Text style={styles.confirmBtnText}>🗑️ Delete ({selectedFeedbacks.size})</Text>
              </Pressable>
            )}
          </View>
        )}
        <ScrollView style={{ width: '100%' }} contentContainerStyle={{ paddingBottom: 40 }}>
          {feedbacks.length === 0 && <Text style={styles.emptyText}>No feedbacks yet! 🎉</Text>}
          {newFeedbacks.length > 0 && <><Text style={styles.feedbackSection}>🆕 New</Text>{newFeedbacks.map((f) => <FeedbackCard key={f.id} feedback={f} />)}</>}
          {fixFeedbacks.length > 0 && <><Text style={styles.feedbackSection}>🔧 To Fix</Text>{fixFeedbacks.map((f) => <FeedbackCard key={f.id} feedback={f} />)}</>}
          {ignoredFeedbacks.length > 0 && <><Text style={styles.feedbackSection}>🚫 Ignored</Text>{ignoredFeedbacks.map((f) => <FeedbackCard key={f.id} feedback={f} />)}</>}
        </ScrollView>
        <Pressable style={styles.backBtn2} onPress={() => { setSelectedFeedbacks(new Set()); setScreen('schedule'); }}>
          <Text style={styles.confirmBtnText}>← Back</Text>
        </Pressable>
        <StatusBar style="auto" />
      </View>
    );
  }

  if (screen === 'history') {
    const pastGames = games.filter((g) => g.status === 'completed' || g.status === 'cancelled');
    const allSelected = pastGames.length > 0 && pastGames.every((g) => selectedGames.has(g.id));
    return (
      <View style={styles.container}>
        <FallingCards />
        <Text style={styles.title}>{APP_NAME}</Text>
        <Text style={styles.subtitle}>Game History 📜</Text>
        {isAdmin && pastGames.length > 0 && (
          <View style={styles.selectionToolbar}>
            <Pressable
              style={styles.selectAllBtn}
              onPress={() => {
                if (allSelected) setSelectedGames(new Set());
                else setSelectedGames(new Set(pastGames.map((g) => g.id)));
              }}
            >
              <Text style={styles.selectAllBtnText}>{allSelected ? '☑ Deselect All' : '☐ Select All'}</Text>
            </Pressable>
            {selectedGames.size > 0 && (
              <Pressable style={styles.deleteSelectedBtn} onPress={deleteSelectedGames}>
                <Text style={styles.confirmBtnText}>🗑️ Delete ({selectedGames.size})</Text>
              </Pressable>
            )}
          </View>
        )}
        <ScrollView style={{ width: '100%' }} contentContainerStyle={{ paddingBottom: 40 }}>
          {pastGames.length === 0 && <Text style={styles.emptyText}>No past games yet. Go play! 🃏</Text>}
          {pastGames.map((game) => {
            const attending = Object.entries(game.rsvps || {}).filter(([, v]) => v).map(([k]) => k).join(', ');
            const snackLines = SNACK_ITEMS.map((item) => {
              const val = game.snacks?.[item.id];
              if (!val || (Array.isArray(val) && val.length === 0)) return null;
              const who = Array.isArray(val) ? val.join(' & ') : val;
              const label = item.id === 'other' ? (game.otherText || 'Other') : item.label;
              return `${item.icon} ${label}: ${who}`;
            }).filter(Boolean).join('\n');
            const isSelected = selectedGames.has(game.id);
            return (
              <Pressable
                key={game.id}
                onPress={() => isAdmin && toggleGameSelection(game.id)}
                style={[styles.card, styles.historyCard, isSelected && styles.cardSelected]}
              >
                {isAdmin && (
                  <Text style={styles.checkboxIcon}>{isSelected ? '☑' : '☐'}</Text>
                )}
                <Text style={styles.historyStatus}>{game.status === 'cancelled' ? '🚫 Cancelled' : '✅ Completed'}</Text>
                <Text style={styles.historyDate}>{`📅 ${formatDateEnglish(game.date)} at ${game.time}`}</Text>
                <Text style={styles.historyDetail}>{`🏠 ${game.host}`}</Text>
                <Text style={styles.historyDetail}>{`🎮 Blinds: ${game.blinds} | Rebuy: ${game.rebuy} NIS | Rate: ${game.exchangeRate}`}</Text>
                {attending ? <Text style={styles.historyDetail}>{`👥 ${attending}`}</Text> : null}
                {snackLines ? <Text style={styles.historyDetail}>{snackLines}</Text> : null}
                {game.payboxLink ? <Pressable onPress={() => Linking.openURL(game.payboxLink)}><Text style={styles.payboxLink}>💰 Paybox</Text></Pressable> : null}
              </Pressable>
            );
          })}
        </ScrollView>
        <Pressable style={styles.backBtn2} onPress={() => { setSelectedGames(new Set()); setScreen('schedule'); }}>
          <Text style={styles.confirmBtnText}>← Back</Text>
        </Pressable>
        <StatusBar style="auto" />
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', alignItems: 'center', paddingTop: 60, padding: 24, ...(Platform.OS === 'web' ? { maxWidth: 480, marginHorizontal: 'auto', width: '100%' } : {}) },
  fallingCard: { position: 'absolute', top: 0, opacity: 0.6, zIndex: 0, width: 36, height: 52, backgroundColor: 'white', borderRadius: 6, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 4 },
  title: { color: '#fde68a', fontSize: 32, fontWeight: '700', marginBottom: 4, zIndex: 1 },
  subtitle: { color: '#cbd5e1', fontSize: 16, marginBottom: 16, textAlign: 'center', zIndex: 1 },
  membersRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginBottom: 16, zIndex: 1, direction: 'ltr' },
  memberAvatar: { alignItems: 'center', width: (width - 48) / 6 },
  memberImgContainer: { width: 52, height: 65, borderRadius: 10, overflow: 'hidden', borderWidth: 2, borderColor: '#fde68a' },
  memberImg: { width: 52, height: 80, top: -5 },
  memberName: { color: '#94a3b8', fontSize: 10, marginTop: 4, textAlign: 'center' },
  card: { width: '100%', backgroundColor: '#1e293b', borderRadius: 16, padding: 20, marginBottom: 24, zIndex: 1 },
  label: { color: '#94a3b8', fontSize: 13, marginBottom: 6, marginTop: 12, textTransform: 'uppercase', letterSpacing: 1 },
  input: { backgroundColor: '#334155', paddingVertical: 14, paddingHorizontal: 16, borderRadius: 10, color: '#f8fafc', fontSize: 16 },
  pickerBtn: { backgroundColor: '#334155', paddingVertical: 14, paddingHorizontal: 16, borderRadius: 10 },
  pickerBtnText: { color: '#f8fafc', fontSize: 16, fontWeight: '500' },
  optionRow: { flexDirection: 'row', justifyContent: 'space-between', direction: 'ltr' },
  optionBtn: { flex: 1, marginHorizontal: 3, paddingVertical: 12, borderRadius: 10, backgroundColor: '#334155', alignItems: 'center' },
  optionBtnActive: { backgroundColor: '#fde68a' },
  optionText: { color: '#f8fafc', fontSize: 13, fontWeight: '600' },
  optionTextActive: { color: '#0f172a' },
  hostRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, direction: 'ltr' },
  hostBtn: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: '#334155', marginBottom: 6 },
  confirmBtn: { marginTop: 24, backgroundColor: '#16a34a', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  doneBtn: { marginTop: 24, backgroundColor: '#0891b2', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  finalizeBtn: { marginTop: 12, backgroundColor: '#7c3aed', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  finishGameBtn: { marginTop: 12, backgroundColor: '#b45309', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  disabledBtn: { backgroundColor: '#475569' },
  shareBtn: { marginTop: 12, backgroundColor: '#2563eb', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  backBtn: { marginTop: 12, backgroundColor: '#475569', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  backBtn2: { width: '100%', backgroundColor: '#475569', paddingVertical: 14, borderRadius: 10, alignItems: 'center', marginBottom: 16, zIndex: 1 },
  clearHistoryBtn: { width: '100%', backgroundColor: '#dc2626', paddingVertical: 14, borderRadius: 10, alignItems: 'center', marginBottom: 10, zIndex: 1 },
  historyBtn: { marginTop: 12, backgroundColor: '#7c3aed', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  feedbackAdminBtn: { marginTop: 12, backgroundColor: '#0891b2', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  confirmBtnText: { color: 'white', fontSize: 16, fontWeight: '700', letterSpacing: 0.5 },
  activeBanner: { backgroundColor: '#16a34a', borderRadius: 10, padding: 12, marginBottom: 12, width: '100%', zIndex: 1 },
  activeBannerText: { color: 'white', fontWeight: '600', textAlign: 'center' },
  rsvpRow: { flexDirection: 'row', gap: 12, marginTop: 8, direction: 'ltr' },
  rsvpBtn: { flex: 1, paddingVertical: 16, paddingHorizontal: 8, borderRadius: 12, alignItems: 'center', justifyContent: 'center', minHeight: 60, borderWidth: 2, borderColor: '#475569' },
  rsvpActive: { borderColor: '#fde68a', borderWidth: 3 },
  rsvpBtnText: { color: 'white', fontWeight: '700', fontSize: 15, textAlign: 'center' },
  creatorNote: { color: '#fde68a', textAlign: 'center', marginTop: 12, fontSize: 14 },
  memberRsvpRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#334155', direction: 'ltr' },
  memberRsvpName: { color: '#f8fafc', fontSize: 15 },
  memberRsvpStatus: { fontSize: 20 },
  tally: { color: '#94a3b8', textAlign: 'center', marginTop: 12, fontSize: 13 },
  confirmedBadge: { color: '#86efac', textAlign: 'center', fontSize: 18, fontWeight: '700', marginTop: 12 },
  adminBtn: { marginTop: 12, backgroundColor: '#d97706', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  cancelBtn: { marginTop: 12, backgroundColor: '#dc2626', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  gameInfoText: { color: '#cbd5e1', fontSize: 15, marginBottom: 4 },
  snackRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#334155', borderRadius: 12, padding: 14, marginBottom: 4, direction: 'ltr' },
  snackRowMine: { borderWidth: 2, borderColor: '#fde68a' },
  snackRowFull: { opacity: 0.5 },
  snackIcon: { fontSize: 28, marginRight: 14 },
  snackInfo: { flex: 1 },
  snackLabel: { color: '#f8fafc', fontSize: 15, fontWeight: '600' },
  snackClaimants: { color: '#86efac', fontSize: 12, marginTop: 2 },
  snackStatus: { fontSize: 20, color: '#64748b' },
  snackStatusAvailable: { color: '#fde68a', fontSize: 24, fontWeight: '700' },
  otherContainer: { backgroundColor: '#334155', borderRadius: 12, padding: 10, marginBottom: 10, marginTop: -2 },
  otherInput: { backgroundColor: '#1e293b', color: '#f8fafc', borderRadius: 8, padding: 10, fontSize: 14 },
  noTimesText: { color: '#ef4444', fontSize: 13, marginTop: 8, textAlign: 'center' },
  infoMsg: { color: '#94a3b8', fontSize: 14, textAlign: 'center', marginVertical: 12 },
  emptyText: { color: '#64748b', textAlign: 'center', fontSize: 16, marginTop: 40 },
  historyCard: { marginBottom: 16 },
  historyStatus: { color: '#fde68a', fontWeight: '700', fontSize: 14, marginBottom: 6 },
  historyDate: { color: '#f8fafc', fontSize: 16, fontWeight: '600' },
  historyDetail: { color: '#94a3b8', fontSize: 13, marginTop: 4 },
  payboxLink: { color: '#60a5fa', marginTop: 8, fontSize: 14, fontWeight: '600' },
  starsRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 8, gap: 12 },
  star: { fontSize: 40, color: '#475569' },
  starActive: { color: '#fde68a' },
  feedbackCard: { backgroundColor: '#1e293b', borderRadius: 12, padding: 16, marginBottom: 12, zIndex: 1 },
  feedbackHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8, direction: 'ltr' },
  feedbackMember: { color: '#fde68a', fontWeight: '700', fontSize: 15 },
  feedbackStars: { color: '#fde68a', fontSize: 16 },
  feedbackComment: { color: '#cbd5e1', fontSize: 14, marginBottom: 8 },
  feedbackStatus: { color: '#64748b', fontSize: 12, marginBottom: 8 },
  feedbackActions: { flexDirection: 'row', gap: 10, direction: 'ltr' },
  fixBtn: { flex: 1, backgroundColor: '#d97706', paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  ignoreBtn: { flex: 1, backgroundColor: '#475569', paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  feedbackBtnText: { color: 'white', fontWeight: '700', fontSize: 13 },
  feedbackSection: { color: '#94a3b8', fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8, marginTop: 16, zIndex: 1 },
  editGameBtn: { marginTop: 12, backgroundColor: '#0891b2', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  royalRow: { flexDirection: 'row', justifyContent: 'center', marginBottom: 14, marginTop: 4, zIndex: 1 },
  royalCard: { width: 46, height: 64, backgroundColor: 'white', borderRadius: 6, marginHorizontal: -3, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#cbd5e1', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 3, elevation: 3 },
  royalRank: { color: '#0f172a', fontSize: 18, fontWeight: '800' },
  royalSuit: { color: '#0f172a', fontSize: 22 },
  nameList: { maxHeight: 220, marginTop: 8, marginBottom: 8 },
  nameListItem: { backgroundColor: '#334155', paddingVertical: 13, paddingHorizontal: 16, borderRadius: 10, marginBottom: 6 },
  nameListText: { color: '#f8fafc', fontSize: 16, fontWeight: '600' },
  namePickerGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 8, gap: 12 },
  namePickerItem: { alignItems: 'center', width: '30%' },
  namePickerLabel: { color: '#fde68a', fontSize: 13, fontWeight: '700', marginTop: 6, textAlign: 'center' },
  cardSelected: { borderWidth: 2, borderColor: '#ef4444' },
  checkboxIcon: { color: '#ef4444', fontSize: 18, fontWeight: '700', marginBottom: 4 },
  selectionToolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', marginBottom: 8, gap: 8, direction: 'ltr', zIndex: 1 },
  selectAllBtn: { flex: 1, backgroundColor: '#334155', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, alignItems: 'center' },
  selectAllBtnText: { color: '#f8fafc', fontSize: 14, fontWeight: '600' },
  deleteSelectedBtn: { flex: 1, backgroundColor: '#dc2626', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, alignItems: 'center' },
});
