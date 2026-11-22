// Guest page wording in Thai, English and Simplified Chinese.
// Booking values (occasion, diets, spice, contact) are stored in Thai so staff always read them the same way;
// only their labels change with the language.
import { useSyncExternalStore } from 'react';
import type { Zone } from '../types';
import type { CalLabels } from '../components/MonthCalendar';
import { HALAL_EN, HALAL_TH, HALAL_ZH, TERMS, TERMS_EN, TERMS_ZH } from '../../shared/venue';

export type Lang = 'th' | 'en' | 'zh';
export const LANGS: { id: Lang; label: string; html: string }[] = [
  { id: 'th', label: 'TH', html: 'th' },
  { id: 'en', label: 'EN', html: 'en' },
  { id: 'zh', label: '中文', html: 'zh-Hans' },
];

// ---- Current language: ?lang=en in the link wins (handy for LINE menus or Instagram), then the guest's last choice, then the phone's language.
const KEY = 'bs-lang';
const isLang = (v: unknown): v is Lang => v === 'th' || v === 'en' || v === 'zh';
function initial(): Lang {
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (isLang(q)) return q;
    const saved = localStorage.getItem(KEY);
    if (isLang(saved)) return saved;
  } catch { /* storage blocked: fall through */ }
  // Thai by default (many Thai guests keep their phone in English); Chinese phones get Chinese, other foreign languages English.
  const nav = (navigator.language || '').toLowerCase();
  return nav.startsWith('zh') ? 'zh' : !nav || nav.startsWith('th') || nav.startsWith('en') ? 'th' : 'en';
}
let lang: Lang = typeof window === 'undefined' ? 'th' : initial();
const subs = new Set<() => void>();
export function setLang(l: Lang) {
  lang = l;
  try { localStorage.setItem(KEY, l); } catch { /* ignore */ }
  subs.forEach(f => f());
}
export function useLang(): [Lang, Dict] {
  const l = useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => lang, () => lang);
  return [l, DICT[l]];
}

// ---- Dates
const DOW = { th: ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], zh: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] };
const MON_TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ymd = (s: string) => { const [y, m, d] = s.split('-').map(Number); return { y, m, d, w: new Date(Date.UTC(y, m - 1, d)).getUTCDay() }; };
function day(l: Lang, s: string, year: boolean) {
  const { y, m, d, w } = ymd(s);
  if (l === 'zh') return `${year ? y + '年' : ''}${m}月${d}日 ${DOW.zh[w]}`;
  if (l === 'en') return `${DOW.en[w]} ${d} ${MON_EN[m - 1]}${year ? ' ' + y : ''}`;
  return `${DOW.th[w]} ${d} ${MON_TH[m - 1]}${year ? ' ' + (y + 543) : ''}`;
}


const th = {
  title: 'จองโต๊ะ',
  tagline: 'ร้านอาหารและคาเฟ่ริมแม่น้ำ วิววัดอรุณ',
  steps: { 1: 'จำนวนและเวลา', 2: 'เลือกโซน', 3: 'ข้อมูลผู้จอง', 4: 'ส่งการจองแล้ว' } as Record<1 | 2 | 3 | 4, string>,
  stepOf: (i: number, n: number, name: string) => `ขั้นตอน ${i} จาก ${n} · ${name}`,
  back: 'ย้อนกลับ',
  language: 'ภาษา',
  heroAlt: 'วิววัดอรุณยามเย็น',
  bookHead: 'จองที่นั่ง',
  intro: (open: string, last: string, hrs: number) => `รับจองออนไลน์ ${open}–${last} · ใช้ที่นั่งได้ ${hrs} ชั่วโมง · มาคนเดียวก็จองได้`,
  guests: 'จำนวนลูกค้า',
  less: 'ลดจำนวน', more: 'เพิ่มจำนวน',
  maxNote: (n: number) => `จองออนไลน์ได้สูงสุด ${n} ท่าน · กลุ่มใหญ่กว่านี้ กรุณาติดต่อร้าน`,
  date: 'วันที่',
  advance: (d: string) => `รับจองล่วงหน้าได้ถึง ${d} · หากต้องการจองล่วงหน้ามากกว่านี้ กรุณาติดต่อร้าน`,
  time: 'เวลา',
  loading: 'กำลังโหลด…',
  slotsFree: (n: number) => `ว่าง ${n} ช่วงเวลา`,
  closedToday: 'ปิดรับจองวันนี้แล้ว',
  fullDay: 'เต็มแล้ว',
  occasion: 'โอกาสพิเศษ',
  occasions: { 'ไม่มี': 'ไม่มี', 'วันเกิด': 'วันเกิด', 'ครบรอบ': 'ครบรอบ', 'ธุรกิจ': 'ธุรกิจ', 'ดินเนอร์คู่รัก': 'ดินเนอร์คู่รัก' } as Record<string, string>,
  pickZone: 'เลือกโซน',
  holiday: 'ราคาวันหยุด/เทศกาล',
  loadingPlan: 'กำลังโหลดผังร้าน…',
  planHint: 'แตะโซนเพื่อเลือกและซูมดู · กด 📷 เพื่อดูวิว · ลากเพื่อเลื่อน ถ่างสองนิ้วเพื่อซูม',
  assignHint: 'ร้านจะจัดโต๊ะให้ในโซนที่เลือก',
  whole: 'ดูทั้งร้าน',
  zoomIn: 'ซูมเข้า', zoomOut: 'ซูมออก',
  seeView: 'ดูวิว',
  picked: '✓ เลือกแล้ว',
  free: 'ว่าง',
  why: { max: (n: number) => `สูงสุด ${n} ท่าน`, solo: () => 'ไม่รับจอง 1 ท่าน', size: (n: number) => `ไม่มีโต๊ะสำหรับ ${n} ท่าน`, full: () => 'เต็มแล้วในเวลานี้' },
  minSpend: 'ยอดใช้จ่ายขั้นต่ำ',
  minShort: 'ขั้นต่ำ',
  zoneName: { front: 'Front Row', back: 'Back Row', balcony: 'Balcony', room: 'Balcony Room' } as Record<Zone, string>,
  zoneInfo: {
    front: 'River Room แถวหน้า ติดกระจก วิววัดอรุณเต็มตา · โต๊ะกลม 2–3 ท่าน',
    back: 'River Room แถวหลัง ที่นั่งเดี่ยวยกระดับ หันหน้าสู่แม่น้ำ · มาคนเดียวได้',
    balcony: 'ระเบียงเปิดโล่ง รับลมริมน้ำ · โต๊ะกลม 2 ท่าน',
    room: 'ห้องด้านใน ที่นั่งเคาน์เตอร์ (มาคนเดียวได้) และโต๊ะ 3–4 ท่าน',
  } as Record<Zone, string>,
  viewOf: (z: string) => `วิวจาก ${z}`,
  close: 'ปิด',
  photoSoon: 'รูปวิวจากโซนนี้กำลังจะมาเร็ว ๆ นี้',
  details: 'ข้อมูลผู้จอง',
  first: 'ชื่อ', last: 'นามสกุล',
  mobile: 'เบอร์มือถือ',
  country: 'รหัสประเทศ',
  phonePh: 'เบอร์โทรศัพท์',
  email: 'อีเมล',
  emailNote: '(ไม่บังคับ) · ใส่ไว้เพื่อรับอีเมลยืนยัน',
  contactVia: 'ช่องทางติดต่อที่สะดวก',
  contacts: { LINE: 'LINE', WhatsApp: 'WhatsApp', Email: 'อีเมล', Facebook: 'Facebook' } as Record<string, string>,
  diets: 'อาหารที่แพ้ / ข้อจำกัด',
  dietOpts: { 'แพ้อาหารทะเล': 'แพ้อาหารทะเล', 'แพ้ถั่ว': 'แพ้ถั่ว', 'กลูเตนฟรี': 'กลูเตนฟรี', 'มังสวิรัติ': 'มังสวิรัติ', 'อื่น ๆ': 'อื่น ๆ' } as Record<string, string>,
  halal: HALAL_TH,
  spice: 'ระดับความเผ็ด',
  spiceOpts: { 'ไม่เผ็ด': 'ไม่เผ็ด', 'เผ็ดน้อย': 'เผ็ดน้อย', 'เผ็ดกลาง': 'เผ็ดกลาง', 'เผ็ดมาก': 'เผ็ดมาก' } as Record<string, string>,
  requests: 'คำขอพิเศษ',
  requestsPh: 'รายละเอียดอาหารที่แพ้ เค้กวันเกิด เก้าอี้เด็ก…',
  agree: 'ยอมรับเงื่อนไขการจอง',
  terms: TERMS,
  consent: 'และยินยอมให้ร้านใช้ชื่อ เบอร์ และอีเมลเพื่อจัดการการจองนี้',
  reserved: 'สำรองที่นั่งแล้ว',
  booked: 'จองเรียบร้อย',
  pendingNote: 'การจองจะได้รับการยืนยันเมื่อร้านได้รับยอดใช้จ่ายขั้นต่ำ',
  seeYou: (v: string) => `แล้วพบกันที่ ${v}`,
  assigned: (z: string) => `ร้านจะจัดโต๊ะให้ในโซน ${z}`,
  rowNo: 'เลขที่จอง', rowStatus: 'สถานะ', rowDate: 'วันที่', rowTime: 'เวลา', rowPax: 'จำนวน', rowZone: 'โซน', rowName: 'ชื่อ',
  statusPending: 'สำรองที่นั่ง · รอชำระ', statusOk: 'ยืนยันแล้ว',
  hold: 'ถือที่นั่ง 15 นาที',
  pax: (n: number) => `${n} ท่าน`,
  pay: 'ชำระยอดใช้จ่ายขั้นต่ำ',
  bank: 'ธนาคาร', accName: 'ชื่อบัญชี', accNo: 'เลขที่บัญชี',
  slip: ['โอนแล้วกรุณาส่งสลิปพร้อมเลขที่จอง', 'ให้ร้านทาง LINE'] as [string, string],
  sendSlip: 'ส่งสลิปทาง LINE',
  addCal: 'เพิ่มในปฏิทิน',
  map: 'แผนที่ร้าน',
  lineUs: 'ติดต่อร้านทาง LINE',
  tel: 'โทร',
  nextZone: 'ถัดไป · เลือกโซน',
  nextBook: (z: string) => `ถัดไป · จอง ${z}`,
  chooseZone: 'เลือกโซนที่ต้องการ',
  sending: 'กำลังส่ง…',
  send: 'ส่งการจอง',
  again: 'จองโต๊ะอีกครั้ง',
  icsSummary: (v: string, n: number) => `${v} · ${n} ท่าน`,
  icsNo: (no: string) => `เลขที่จอง ${no}`,
  err: {
    offline: 'ยังไม่เปิดรับจองออนไลน์ กรุณาติดต่อร้าน',
    date: 'วันที่นี้ไม่เปิดรับจองออนไลน์',
    past: 'เวลานี้ผ่านไปแล้ว กรุณาเลือกเวลาอื่น',
    'time-full': 'ขออภัย เวลานี้เต็มแล้ว กรุณาเลือกเวลาอื่น',
    group: 'กลุ่มขนาดนี้กรุณาติดต่อร้านทาง LINE',
    'area-full': 'ขออภัย โซนนี้เต็มแล้วในเวลานี้ กรุณาเลือกโซนหรือเวลาอื่น',
    network: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต',
    other: 'เกิดข้อผิดพลาด กรุณาลองใหม่',
  } as Record<string, string>,
  notOnline: 'ยังไม่เปิดรับจองออนไลน์',
  notOnlineNote: 'กรุณาจองโต๊ะทาง LINE หรือโทรศัพท์',
  cal: {
    title: (y: number, m: number) => `${['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'][m]} ${y + 543}`,
    week: ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'], today: 'วันนี้', tomorrow: 'พรุ่งนี้', week1: '+1 สัปดาห์', prev: 'เดือนก่อน', next: 'เดือนถัดไป',
  } as CalLabels,
  fmtD: (s: string) => day('th', s, false),
  fmtDLong: (s: string) => day('th', s, true),
};
export type Dict = typeof th;

const en: Dict = {
  title: 'Book a table',
  tagline: 'Riverside restaurant & café with a view of Wat Arun',
  steps: { 1: 'Guests & time', 2: 'Choose an area', 3: 'Your details', 4: 'Booking sent' },
  stepOf: (i, n, name) => `Step ${i} of ${n} · ${name}`,
  back: 'Back',
  language: 'Language',
  heroAlt: 'Wat Arun at sunset',
  bookHead: 'Book a table',
  intro: (open, last, hrs) => `Online booking ${open}–${last} · Tables for ${hrs} hours · Solo guests welcome`,
  guests: 'Guests',
  less: 'Fewer guests', more: 'More guests',
  maxNote: n => `Online booking is for up to ${n} guests · For larger groups, please contact us`,
  date: 'Date',
  advance: d => `You can book up to ${d} · To book further ahead, please contact us`,
  time: 'Time',
  loading: 'Loading…',
  slotsFree: n => `${n} time${n === 1 ? '' : 's'} available`,
  closedToday: 'Closed for bookings today',
  fullDay: 'Fully booked',
  occasion: 'Occasion',
  occasions: { 'ไม่มี': 'None', 'วันเกิด': 'Birthday', 'ครบรอบ': 'Anniversary', 'ธุรกิจ': 'Business', 'ดินเนอร์คู่รัก': 'Date night' },
  pickZone: 'Choose an area',
  holiday: 'Holiday pricing',
  loadingPlan: 'Loading the floor plan…',
  planHint: 'Tap an area to choose it and zoom in · Tap 📷 to see the view · Drag to move, pinch to zoom',
  assignHint: 'We assign your table within the area you choose',
  whole: 'Whole venue',
  zoomIn: 'Zoom in', zoomOut: 'Zoom out',
  seeView: 'See the view from here',
  picked: '✓ Selected',
  free: 'Available',
  why: { max: n => `Up to ${n} guests`, solo: () => 'Not for 1 guest', size: n => `No table for ${n}`, full: () => 'Full at this time' },
  minSpend: 'Minimum spend',
  minShort: 'min.',
  zoneName: { front: 'Front Row', back: 'Back Row', balcony: 'Balcony', room: 'Balcony Room' },
  zoneInfo: {
    front: 'River Room, front row by the glass with a full view of Wat Arun · Round tables for 2–3',
    back: 'River Room, back row · Raised single seats facing the river · Great for solo guests',
    balcony: 'Open-air balcony with the river breeze · Round tables for 2',
    room: 'Indoor room · Counter seats (solo welcome) and a table for 3–4',
  },
  viewOf: z => `View from ${z}`,
  close: 'Close',
  photoSoon: 'Photos of the view from this area are coming soon',
  details: 'Your details',
  first: 'First name', last: 'Last name',
  mobile: 'Mobile number',
  country: 'Country code',
  phonePh: 'Phone number',
  email: 'Email',
  emailNote: '(optional) · for a confirmation email',
  contactVia: 'Preferred contact',
  contacts: { LINE: 'LINE', WhatsApp: 'WhatsApp', Email: 'Email', Facebook: 'Facebook' },
  diets: 'Allergies / dietary needs',
  dietOpts: { 'แพ้อาหารทะเล': 'Seafood allergy', 'แพ้ถั่ว': 'Nut allergy', 'กลูเตนฟรี': 'Gluten-free', 'มังสวิรัติ': 'Vegetarian', 'อื่น ๆ': 'Other' },
  halal: HALAL_EN,
  spice: 'Spice level',
  spiceOpts: { 'ไม่เผ็ด': 'Not spicy', 'เผ็ดน้อย': 'Mild', 'เผ็ดกลาง': 'Medium', 'เผ็ดมาก': 'Hot' },
  requests: 'Special requests',
  requestsPh: 'Allergy details, birthday cake, baby chair…',
  agree: 'I accept the booking terms',
  terms: TERMS_EN,
  consent: 'and agree that the restaurant may use my name, phone and email to manage this booking.',
  reserved: 'Seat reserved',
  booked: "You're booked",
  pendingNote: 'Your booking is confirmed once the restaurant receives the minimum spend.',
  seeYou: v => `See you at ${v}`,
  assigned: z => `We'll seat you in ${z}`,
  rowNo: 'Booking no.', rowStatus: 'Status', rowDate: 'Date', rowTime: 'Time', rowPax: 'Guests', rowZone: 'Area', rowName: 'Name',
  statusPending: 'Reserved · awaiting payment', statusOk: 'Confirmed',
  hold: 'table held 15 min',
  pax: n => `${n} guest${n === 1 ? '' : 's'}`,
  pay: 'Pay the minimum spend',
  bank: 'Bank', accName: 'Account name', accNo: 'Account no.',
  slip: ['After transferring, please send the slip with booking no.', 'to us on LINE'],
  sendSlip: 'Send slip on LINE',
  addCal: 'Add to calendar',
  map: 'Map',
  lineUs: 'Contact us on LINE',
  tel: 'Tel',
  nextZone: 'Next · Choose an area',
  nextBook: z => `Next · Book ${z}`,
  chooseZone: 'Choose an area',
  sending: 'Sending…',
  send: 'Send booking',
  again: 'Make another booking',
  icsSummary: (v, n) => `${v} · ${n} guest${n === 1 ? '' : 's'}`,
  icsNo: no => `Booking no. ${no}`,
  err: {
    offline: 'Online booking is not open yet. Please contact us.',
    date: 'Online booking is not open for this date.',
    past: 'This time has passed. Please choose another time.',
    'time-full': 'Sorry, this time is now full. Please choose another time.',
    group: 'For a group this size, please contact us on LINE.',
    'area-full': 'Sorry, this area has just filled up at this time. Please choose another area or time.',
    network: "Can't reach the server. Please check your internet connection.",
    other: 'Something went wrong. Please try again.',
  },
  notOnline: 'Online booking is not available yet',
  notOnlineNote: 'Please book by LINE or phone.',
  cal: {
    title: (y, m) => `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m]} ${y}`,
    week: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'], today: 'Today', tomorrow: 'Tomorrow', week1: '+1 week', prev: 'Previous month', next: 'Next month',
  },
  fmtD: s => day('en', s, false),
  fmtDLong: s => day('en', s, true),
};

const zh: Dict = {
  title: '预订座位',
  tagline: '湄南河畔餐厅与咖啡馆 · 郑王庙景观',
  steps: { 1: '人数与时间', 2: '选择区域', 3: '预订人信息', 4: '预订已提交' },
  stepOf: (i, n, name) => `第 ${i} 步，共 ${n} 步 · ${name}`,
  back: '返回',
  language: '语言',
  heroAlt: '日落时分的郑王庙',
  bookHead: '预订座位',
  intro: (open, last, hrs) => `在线预订 ${open}–${last} · 用餐时间 ${hrs} 小时 · 欢迎单人预订`,
  guests: '人数',
  less: '减少人数', more: '增加人数',
  maxNote: n => `在线预订最多 ${n} 位 · 更大的团体请联系餐厅`,
  date: '日期',
  advance: d => `最远可预订至 ${d} · 如需更早预订，请联系餐厅`,
  time: '时间',
  loading: '加载中…',
  slotsFree: n => `可订 ${n} 个时段`,
  closedToday: '今日已停止预订',
  fullDay: '已订满',
  occasion: '特别场合',
  occasions: { 'ไม่มี': '无', 'วันเกิด': '生日', 'ครบรอบ': '纪念日', 'ธุรกิจ': '商务', 'ดินเนอร์คู่รัก': '情侣晚餐' },
  pickZone: '选择区域',
  holiday: '节假日价格',
  loadingPlan: '正在加载平面图…',
  planHint: '点击区域即可选择并放大 · 点击 📷 查看景观 · 单指拖动，双指缩放',
  assignHint: '餐厅将在您所选区域内安排桌位',
  whole: '查看全店',
  zoomIn: '放大', zoomOut: '缩小',
  seeView: '查看此区域的景观',
  picked: '✓ 已选',
  free: '可订',
  why: { max: n => `最多 ${n} 位`, solo: () => '不接受单人预订', size: n => `没有适合 ${n} 位的桌子`, full: () => '该时段已满' },
  minSpend: '最低消费',
  minShort: '最低消费',
  zoneName: { front: '前排 Front Row', back: '后排 Back Row', balcony: '露台 Balcony', room: '露台室内 Balcony Room' },
  zoneInfo: {
    front: '河景厅前排，紧邻落地窗，郑王庙一览无余 · 2–3 人圆桌',
    back: '河景厅后排，抬高的单人座位，面朝河景 · 适合单人',
    balcony: '开放式露台，享受河风 · 2 人圆桌',
    room: '室内区域 · 吧台座位（可单人）及 3–4 人餐桌',
  },
  viewOf: z => `${z} 的景观`,
  close: '关闭',
  photoSoon: '此区域的景观照片即将上线',
  details: '预订人信息',
  first: '名', last: '姓',
  mobile: '手机号码',
  country: '国家/地区代码',
  phonePh: '手机号码',
  email: '电子邮箱',
  emailNote: '（选填）· 用于接收确认邮件',
  contactVia: '首选联系方式',
  contacts: { LINE: 'LINE', WhatsApp: 'WhatsApp', Email: '邮箱', Facebook: 'Facebook' },
  diets: '过敏 / 饮食限制',
  dietOpts: { 'แพ้อาหารทะเล': '海鲜过敏', 'แพ้ถั่ว': '坚果过敏', 'กลูเตนฟรี': '无麸质', 'มังสวิรัติ': '素食', 'อื่น ๆ': '其他' },
  halal: HALAL_ZH,
  spice: '辣度',
  spiceOpts: { 'ไม่เผ็ด': '不辣', 'เผ็ดน้อย': '微辣', 'เผ็ดกลาง': '中辣', 'เผ็ดมาก': '特辣' },
  requests: '特别要求',
  requestsPh: '过敏详情、生日蛋糕、儿童座椅…',
  agree: '我接受预订条款',
  terms: TERMS_ZH,
  consent: '并同意餐厅使用我的姓名、电话和邮箱处理本次预订。',
  reserved: '座位已保留',
  booked: '预订成功',
  pendingNote: '餐厅收到最低消费款项后，预订即确认。',
  seeYou: v => `期待在 ${v} 与您见面`,
  assigned: z => `餐厅将在 ${z} 为您安排座位`,
  rowNo: '预订编号', rowStatus: '状态', rowDate: '日期', rowTime: '时间', rowPax: '人数', rowZone: '区域', rowName: '姓名',
  statusPending: '已保留 · 待付款', statusOk: '已确认',
  hold: '座位保留 15 分钟',
  pax: n => `${n} 位`,
  pay: '支付最低消费',
  bank: '银行', accName: '账户名', accNo: '账号',
  slip: ['转账后，请通过 LINE 发送转账凭证并注明预订编号', ''],
  sendSlip: '通过 LINE 发送凭证',
  addCal: '添加到日历',
  map: '地图',
  lineUs: '通过 LINE 联系我们',
  tel: '电话',
  nextZone: '下一步 · 选择区域',
  nextBook: z => `下一步 · 预订 ${z}`,
  chooseZone: '请选择区域',
  sending: '提交中…',
  send: '提交预订',
  again: '再次预订',
  icsSummary: (v, n) => `${v} · ${n} 位`,
  icsNo: no => `预订编号 ${no}`,
  err: {
    offline: '尚未开放在线预订，请联系餐厅。',
    date: '该日期暂不接受在线预订。',
    past: '该时间已过，请选择其他时间。',
    'time-full': '抱歉，该时段已满，请选择其他时间。',
    group: '此人数的团体请通过 LINE 联系餐厅。',
    'area-full': '抱歉，该区域此时段刚刚订满，请选择其他区域或时间。',
    network: '无法连接服务器，请检查网络。',
    other: '出错了，请重试。',
  },
  notOnline: '尚未开放在线预订',
  notOnlineNote: '请通过 LINE 或电话预订。',
  cal: {
    title: (y, m) => `${y}年${m + 1}月`,
    week: ['日', '一', '二', '三', '四', '五', '六'], today: '今天', tomorrow: '明天', week1: '+1 周', prev: '上个月', next: '下个月',
  },
  fmtD: s => day('zh', s, false),
  fmtDLong: s => day('zh', s, true),
};

const DICT: Record<Lang, Dict> = { th, en, zh };

/** Error text in the guest's language: known server codes are translated; other Thai server text is kept for Thai only. */
export function errText(t: Dict, l: Lang, e: { code?: string; message: string }) {
  if (e.code && t.err[e.code]) return t.err[e.code];
  return l === 'th' ? e.message : t.err.other;
}
