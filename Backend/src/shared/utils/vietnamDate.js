const { isoParts } = require('./isoCalendar');
const timeZone = 'Asia/Ho_Chi_Minh';
const day = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
const vietnamToday = (now = new Date()) => day.format(now);
const vietnamParts = (now) => isoParts(vietnamToday(now));
const vietnamMidnight = (iso) => Date.parse(iso + 'T00:00:00+07:00') / 1000; // Giây Unix cho FROM_UNIXTIME
module.exports = { vietnamToday, vietnamParts, vietnamMidnight, timeZone };
