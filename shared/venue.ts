// Restaurant details shown on the guest page and in emails. Empty = not given by the restaurant yet (hidden on the page).
export const VENUE = {
  name: 'Before Sunset',
  tagline: 'ร้านอาหารและคาเฟ่ริมแม่น้ำ วิววัดอรุณ',
  phone: '',
  tel: '',
  whatsapp: '',
  facebook: '',
  /** LINE Official Account link: guests book mainly through LINE. */
  line: '',
  address: '',
  maps: '',
  bank: { account: '', no: '', bank: '', type: '' },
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

export const DIET_OPTIONS = ['แพ้อาหารทะเล', 'แพ้ถั่ว', 'กลูเตนฟรี', 'มังสวิรัติ', 'อื่น ๆ'];
export const SPICE_OPTIONS = ['ไม่เผ็ด', 'เผ็ดน้อย', 'เผ็ดกลาง', 'เผ็ดมาก'];
