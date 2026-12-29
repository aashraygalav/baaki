import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { reminderTime, type Bill } from './bills';

const channelId = 'bills';
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

async function ensureChannel() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(channelId, {
      name: 'Reminders', importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
}

export async function allowReminders() {
  await ensureChannel();
  if (!(await Notifications.requestPermissionsAsync()).granted) return false;
  return Platform.OS !== 'android' ||
    (await Notifications.getNotificationChannelAsync(channelId))?.importance !== Notifications.AndroidImportance.NONE;
}

export async function testReminder() {
  if (!await allowReminders()) return false;
  await Notifications.scheduleNotificationAsync({
    identifier: 'baaki-test',
    content: { title: 'baaki.', body: 'Test reminder received.' },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 10, channelId },
  });
  return true;
}

// Serialize reconciliation so an older save cannot re-arm a paid bill.
let queue = Promise.resolve(false);
export function syncReminders(bills: Bill[], daily?: string, alert = false) {
  queue = queue.then(async () => {
    if (Platform.OS === 'android' && (daily || alert || bills.some(bill => bill.remind))) {
      await ensureChannel();
    }
    const granted = (await Notifications.getPermissionsAsync()).granted &&
      (Platform.OS !== 'android' || (await Notifications.getNotificationChannelAsync(channelId))?.importance !== Notifications.AndroidImportance.NONE);
    const wanted = new Map<string, Date>();
    for (const bill of bills) {
      const date = reminderTime(bill.due);
      if (granted && bill.remind && date.getTime() > Date.now()) {
        wanted.set('bill-' + bill.id + '-' + date.getTime(), date);
      }
    }
    const dailyId = granted && daily ? 'log-' + daily : undefined;
    let scheduled = false;
    for (const request of await Notifications.getAllScheduledNotificationsAsync()) {
      if (request.identifier.startsWith('log-')) {
        if (request.identifier === dailyId) scheduled = true;
        else await Notifications.cancelScheduledNotificationAsync(request.identifier);
        continue;
      }
      if (!request.identifier.startsWith('bill-')) continue;
      if (!wanted.delete(request.identifier)) await Notifications.cancelScheduledNotificationAsync(request.identifier);
    }
    for (const [identifier, date] of wanted) {
      await Notifications.scheduleNotificationAsync({
        identifier,
        content: { title: 'baaki.', body: 'A payment is due today. Check Planner.', sound: 'default' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId },
      });
    }
    if (dailyId && daily && !scheduled) {
      const [hour, minute] = daily.split(':').map(Number);
      await Notifications.scheduleNotificationAsync({
        identifier: dailyId,
        content: { title: 'baaki.', body: 'Time to log today’s purchases.' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId },
      });
    }
    if (granted && alert) await Notifications.scheduleNotificationAsync({
      content: { title: 'baaki.', body: 'A category is near its limit. Check Budget.' },
      trigger: null,
    });
    return granted;
  }).catch(() => false);
  return queue;
}
