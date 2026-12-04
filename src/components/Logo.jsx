import logoHorizontalDark from '../assets/logo-horizontal-dark.png';
import logoHorizontalWhite from '../assets/logo-horizontal-white.png';
import logoVerticalDark from '../assets/logo-dark.png';
import logoVerticalWhite from '../assets/logo-white.png';
import emblemDark from '../assets/emblem-dark.png';
import emblemWhite from '../assets/emblem-original.png';

export default function Logo({ 
  w = 150, 
  variant = "horizontal", 
  theme = "dark", 
  className = "", 
  style = {} 
}) {
  const isWhite = theme === "white" || theme === "light";
  
  let src;
  if (variant === "vertical") {
    src = isWhite ? logoVerticalWhite : logoVerticalDark;
  } else if (variant === "emblem") {
    src = isWhite ? emblemWhite : emblemDark;
  } else {
    // default: horizontal
    src = isWhite ? logoHorizontalWhite : logoHorizontalDark;
  }

  return (
    <img 
      src={src} 
      alt="Zeredia Luxury Stays" 
      style={{ 
        width: w, 
        height: 'auto', 
        objectFit: 'contain', 
        display: 'block',
        ...style 
      }} 
      className={className} 
    />
  );
}
