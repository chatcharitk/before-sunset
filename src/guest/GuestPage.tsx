import GuestFlow from './GuestFlow';

/** Public /book page: mobile-first, centred column on larger screens. */
export default function GuestPage() {
  return (
    <div style={{ minHeight: '100dvh', background: '#F6F5F2', display: 'flex', justifyContent: 'center' }}>
      <div style={{ width: '100%', maxWidth: 480, height: '100dvh', display: 'flex', flexDirection: 'column', background: '#FFFFFF', boxShadow: '0 0 0 1px #ECEAE5' }}>
        <GuestFlow />
      </div>
    </div>
  );
}
