import type { Bill } from './bills';

export async function allowReminders() { return false; }
export async function syncReminders(_bills: Bill[], _daily?: string, _alert?: boolean) { return false; }

export async function testReminder() { return false; }
