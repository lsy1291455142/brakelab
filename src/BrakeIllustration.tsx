import rotor from './assets/rotor.webp'

export function BrakeIllustration() {
  return <div className="illustration" aria-hidden="true">
    <div className="blueprint" />
    <div className="assembly">
      <svg viewBox="0 0 400 400" className="scale" fill="none" stroke="currentColor">
        <circle cx="200" cy="200" r="174" strokeDasharray="4 5" />
        <circle cx="200" cy="200" r="195" opacity="0.5" />
        {Array.from({ length: 120 }, (_, i) => <path key={i} d={`M200 13v${i % 5 === 0 ? 10 : 4}`} transform={`rotate(${i * 3} 200 200)`} />)}
        <path d="M-110 200H460M200 -50V440" strokeDasharray="10 5 2 5" />
      </svg>
      <img src={rotor} alt="" width="964" height="960" fetchPriority="high" />
    </div>
  </div>
}
