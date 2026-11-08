import { acquireLock } from '../../src/lib/server/documents/lock';
await acquireLock(process.argv[2]);
console.log('REVIEW_LOCK_READY');
setInterval(() => {}, 60000);
