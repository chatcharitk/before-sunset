import { useState } from 'react';
import { C, MONO } from '../lib/constants';

/** Staff tab: live preview of the public booking page plus the link to share. */
export default function GuestBooking() {
  const url = `${location.origin}/book`;
  const [copied, setCopied] = useState(false);
  const copy = () => { void navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }); };

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: 24, display: 'flex', justifyContent: 'center', gap: 44, alignItems: 'flex-start', flexWrap: 'wrap' }}>
      <div style={{ width: 390, height: 812, border: `10px solid ${C.ink}`, borderRadius: 52, overflow: 'hidden', background: '#FFFFFF', flex: 'none' }}>
        <iframe src="/book" title="หน้าจองสำหรับลูกค้า" style={{ width: '100%', height: '100%', border: 0, display: 'block' }} />
      </div>
      <div style={{ maxWidth: 300, display: 'grid', gap: 18, paddingTop: 30 }}>
        <div style={{ display: 'grid', gap: 8 }}>
          <span style={{ fontWeight: 600, fontSize: 22 }}>หน้าจองสำหรับลูกค้า</span>
          <span style={{ fontSize: 14, color: C.muted, lineHeight: 1.6 }}>ลิงก์จากเว็บไซต์และโปรไฟล์ LINE / WhatsApp เวลาที่มีขีดฆ่าคือช่วงที่ลูกค้าในร้านจะเกินจำนวนที่ผังโต๊ะของวันนั้นรับได้</span>
        </div>
        <div style={{ display: 'grid', gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 500, color: C.muted }}>ลิงก์สำหรับลูกค้า</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <span style={{ flex: 1, minWidth: 0, border: `1px solid ${C.line2}`, borderRadius: 8, padding: '9px 10px', fontFamily: MONO, fontSize: 12, background: '#FFFFFF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{url}</span>
            <button onClick={copy} style={{ flex: 'none', border: `1px solid ${C.ink}`, borderRadius: 8, padding: '0 12px', fontSize: 12, fontWeight: 500, cursor: 'pointer', background: '#FFFFFF' }}>{copied ? 'คัดลอกแล้ว' : 'คัดลอก'}</button>
          </div>
          <a href="/book" target="_blank" rel="noopener" style={{ fontSize: 13 }}>เปิดในแท็บใหม่ ↗</a>
        </div>
        <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.6 }}>ทุกการจองจะได้เลขที่ ES- และเข้ารายการของวันนั้นพร้อมป้าย <b style={{ color: '#9A3A15' }}>ออนไลน์</b> สถานะรอจัดโต๊ะ</span>
        <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.6 }}>การจองที่ทำในตัวอย่างนี้เป็นการจองจริง</span>
      </div>
    </div>
  );
}
