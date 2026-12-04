import Logo from './Logo.jsx';
import { T } from '../utils/theme.js';

export default function LoadingScreen({
  mode = "page", // "full" or "page"
  message = "Loading...",
  sub = null
}) {
  const isFull = mode === "full";

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        minHeight: isFull ? "100vh" : "360px",
        width: "100%",
        height: isFull ? "100vh" : "100%",
        background: isFull ? T.sbg : "transparent",
        position: isFull ? "fixed" : "relative",
        inset: isFull ? 0 : "auto",
        zIndex: isFull ? 9999 : 1,
        padding: 30,
        boxSizing: "border-box"
      }}
    >
      {/* Subtle background glow for luxury feel */}
      <div
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 20
        }}
      >
        <div
          style={{
            position: "absolute",
            width: isFull ? 110 : 80,
            height: isFull ? 110 : 80,
            borderRadius: "50%",
            background: `radial-gradient(circle, ${T.gold}25 0%, transparent 70%)`,
            animation: "pulseGlow 2s ease-in-out infinite"
          }}
        />
        <Logo
          w={isFull ? 160 : 120}
          variant={isFull ? "vertical" : "emblem"}
          theme="dark"
          style={{ position: "relative", zIndex: 2 }}
        />
      </div>

      {/* Elegant Spinner Bar */}
      <div
        style={{
          width: isFull ? 180 : 120,
          height: 3,
          background: `${T.gold}22`,
          borderRadius: 4,
          overflow: "hidden",
          position: "relative",
          marginBottom: 16
        }}
      >
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            bottom: 0,
            width: "45%",
            background: `linear-gradient(90deg, transparent, ${T.gold}, transparent)`,
            borderRadius: 4,
            animation: "shimmerSlide 1.2s cubic-bezier(0.4, 0, 0.2, 1) infinite"
          }}
        />
      </div>

      {/* Status messages */}
      <div
        style={{
          fontSize: isFull ? 13 : 12,
          fontWeight: 600,
          color: T.txt,
          letterSpacing: "0.04em",
          textAlign: "center"
        }}
      >
        {message}
      </div>

      {sub && (
        <div
          style={{
            fontSize: 11,
            color: T.muted,
            marginTop: 4,
            textAlign: "center"
          }}
        >
          {sub}
        </div>
      )}

      <style>{`
        @keyframes pulseGlow {
          0%, 100% { transform: scale(1); opacity: 0.5; }
          50% { transform: scale(1.35); opacity: 0.9; }
        }
        @keyframes shimmerSlide {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(350%); }
        }
      `}</style>
    </div>
  );
}
