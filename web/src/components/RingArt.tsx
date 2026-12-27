import { useEffect, useRef } from "react";
import { CreditCard, Smartphone, Users } from "lucide-react";

// A static projection of a twisted torus. Seed the speckle so the illustration
// stays identical across renders. CSS only animates the three signal markers.
function drawRing(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  let seed = 73;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const tau = Math.PI * 2;
  const { cos, sin } = Math;
  ctx.setTransform(2, 0, 0, 2, 720, 650);
  ctx.clearRect(-360, -325, 720, 650);
  ctx.rotate(-0.54);
  ctx.globalCompositeOperation = "lighter";

  function point(u: number, v: number, noise = 0) {
    const twist = 2 * u + 0.4 * sin(3 * u);
    const a = (84 + 16 * sin(3 * u)) * cos(v);
    const b = 53 * sin(v);
    const r = 212 + a * cos(twist) - b * sin(twist) + noise;
    const z = a * sin(twist) + b * cos(twist) + 36 * sin(2 * u + 1);
    return [cos(u) * r, 0.74 * sin(u) * r + 0.67 * z] as const;
  }

  // Long bright filaments and a field of fine particles around them.
  for (let i = 0; i < 115; i++) {
    ctx.beginPath();
    const v = i / 115 * tau;
    for (let j = 0; j <= 320; j++) {
      const u = j / 320 * tau;
      ctx.lineTo(...point(u, v + u));
    }
    ctx.strokeStyle = i % 9 === 0 ? "#b7fc554f" : "#94e34d16";
    ctx.lineWidth = 0.65;
    ctx.stroke();
  }
  for (let i = 0; i < 92000; i++) {
    const u = random() * tau;
    const v = random() * tau;
    const spread = i < 72000 ? 3 : 130 * random() ** 3;
    const [x, y] = point(u, v, (random() - 0.5) * spread);
    const size = i % 80 === 0 ? 2.2 : 0.45 + random() * 1.15;
    ctx.fillStyle = sin(v + u) > 0 ? "#bdff62" : "#69dfa4";
    ctx.globalAlpha = (0.15 + 0.72 * random()) * (0.68 + 0.31 * sin(u * 3 - 0.5));
    ctx.fillRect(x, y + (random() - 0.5) * spread, size, size);
  }
}

export function RingArt() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (canvas && typeof CanvasRenderingContext2D !== "undefined") drawRing(canvas);
  }, []);
  return (
    <div className="ring-art" aria-hidden="true">
      <canvas width="1440" height="1300" ref={ref} />
      <svg className="orbits" viewBox="0 0 720 650">
        <ellipse cx="360" cy="325" rx="338" ry="245" transform="rotate(-31 360 325)" strokeDasharray="2 6" />
        <ellipse cx="360" cy="325" rx="360" ry="136" transform="rotate(-22 360 325)" />
        <circle cx="360" cy="325" r="295" strokeDasharray="1 7" />
        <path d="M245 206 187 98H76M554 316l45-45h71M330 505l36 60h127" />
        {[[245,206],[554,316],[330,505]].map(([x,y]) => (
          <g key={x}>
            <circle className="pulse" cx={x} cy={y} r="13" />
            <circle cx={x} cy={y} r="6" stroke="#131611" strokeWidth="2" fill="#d2ff8c" />
          </g>
        ))}
      </svg>
      <span className="ring-label"><Smartphone/>Shared device</span>
      <span className="ring-label"><CreditCard/>Card match</span>
      <span className="ring-label"><Users/>Linked accounts</span>
    </div>
  );
}
