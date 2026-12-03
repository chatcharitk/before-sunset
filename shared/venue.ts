// Restaurant details shown on the guest page and in emails. Empty = not given by the restaurant yet (hidden on the page).
export const VENUE = {
  name: 'Before Sunset',
  tagline: 'ร้านอาหารและคาเฟ่ริมแม่น้ำ วิววัดอรุณ',
  phone: '',
  tel: '',
  whatsapp: '',
  facebook: '',
  /** LINE Official Account link: guests book mainly through LINE. */
  line: 'https://line.me/R/ti/p/@476nqlaj',
  address: '',
  maps: '',
  /** Account guests transfer to (Minimum Spending, event deposits). `type` (savings / current) is optional. */
  bank: { account: 'บริษัท อรุโณเทล จำกัด', no: '136-099-9666', bank: 'ธนาคารกรุงเทพ', bankEn: 'Bangkok Bank', type: '' },
};

export const HALAL_TH = 'ร้านไม่ได้รับการรับรองฮาลาล และไม่สามารถรับประกันการเตรียมอาหารตามหลักฮาลาลได้';
export const HALAL_EN = 'Please note that our restaurant is not Halal-certified and cannot guarantee Halal food preparation.';

/** To be confirmed by the restaurant. */
export const TERMS = [
  'ร้านถือที่นั่งให้ไม่เกิน 15 นาทีจากเวลาจอง',
  'ใช้ที่นั่งได้สูงสุด 2 ชั่วโมง หากต้องการเพิ่มเวลา กรุณาแจ้งพนักงาน',
  'ร้านเป็นผู้จัดโต๊ะภายในโซนที่เลือก',
  'หากต้องการยกเลิกหรือเปลี่ยนเวลา กรุณาแจ้งร้านทาง LINE ล่วงหน้า',
]

/** The same terms for English and Chinese guests (keep in step with TERMS). */
export const TERMS_EN = [
  'We hold your table for up to 15 minutes after the booking time.',
  'Tables are for up to 2 hours. Please ask our staff if you would like longer.',
  'The restaurant assigns your table within the area you choose.',
  'To cancel or change your time, please tell us on LINE in advance.',
];
export const TERMS_ZH = [
  '座位自预订时间起最多保留 15 分钟。',
  '每桌用餐时间最长 2 小时，如需延长请告知服务员。',
  '餐厅将在您所选区域内为您安排桌位。',
  '如需取消或更改时间，请提前通过 LINE 告知餐厅。',
];
/** Terms for event days (set menus paid in full), shown before the guest sends the booking. `m` = minutes to pay. */
export const EVENT_TERMS = (m: number) => [
  `ชำระค่าเซ็ตเมนูเต็มจำนวนภายใน ${m} นาทีหลังส่งการจอง และส่งสลิปในหน้านี้ มิฉะนั้นการจองจะถูกยกเลิกอัตโนมัติ`,
  'การจองจะได้รับการยืนยันเมื่อร้านตรวจสอบยอดเงินแล้ว',
  'ไม่สามารถยกเลิกการจองได้ และไม่คืนเงินในทุกกรณี',
  'หากต้องการเปลี่ยนรอบหรือเซ็ตเมนู กรุณาติดต่อร้านทาง LINE (ขึ้นอยู่กับที่ว่าง)',
  'ร้านถือที่นั่งให้ไม่เกิน 15 นาทีจากเวลาเริ่มรอบ และใช้ที่นั่งได้ถึงเวลาจบรอบ',
  'ร้านเป็นผู้จัดโต๊ะภายในโซนที่เลือก',
];
export const EVENT_TERMS_EN = (m: number) => [
  `Pay for your set menus in full within ${m} minutes of booking and send the slip on this page, or the booking is cancelled automatically.`,
  'Your booking is confirmed once the restaurant has checked your payment.',
  'Bookings cannot be cancelled and payments are non-refundable in all cases.',
  'To change your sitting or set menus, please contact us on LINE (subject to availability).',
  'We hold your table for up to 15 minutes after the sitting starts; the table is yours until the sitting ends.',
  'The restaurant assigns your table within the area you choose.',
];
export const EVENT_TERMS_ZH = (m: number) => [
  `请在预订后 ${m} 分钟内全额支付套餐费用并在本页上传转账凭证，否则预订将自动取消。`,
  '餐厅核实款项后，预订即确认。',
  '预订一经确认不可取消，款项在任何情况下均不予退还。',
  '如需更改场次或套餐，请通过 LINE 联系餐厅（视空位而定）。',
  '座位自场次开始起最多保留 15 分钟，可使用至场次结束。',
  '餐厅将在您所选区域内为您安排桌位。',
];
export const HALAL_ZH = '本餐厅未获清真认证，无法保证按清真标准制备食物。';

export const DIET_OPTIONS = ['แพ้อาหารทะเล', 'แพ้ถั่ว', 'กลูเตนฟรี', 'มังสวิรัติ', 'อื่น ๆ'];
export const SPICE_OPTIONS = ['ไม่เผ็ด', 'เผ็ดน้อย', 'เผ็ดกลาง', 'เผ็ดมาก'];

/**
 * Photos of the view from each area, shown by "See the view" on the guest page.
 * The files live in public/zones/; the first photo of each area is the one shown first.
 */
const shots = (z: string, n = 3) => Array.from({ length: n }, (_, i) => `/zones/${z}-${i + 1}.jpg`);
export const ZONE_PHOTOS: Record<'front' | 'back' | 'balcony' | 'room', string[]> = {
  front: shots('front'),     // River Room · Front Row
  back: shots('back'),       // River Room · Back Row
  balcony: shots('balcony', 4), // Outdoor Balcony
  room: shots('room'),       // Balcony Room
};
