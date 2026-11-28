import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

export const WHATSAPP_GREEN = '#25D366';

/** Logo WhatsApp (bulle verte avec combiné blanc). `size` en points. */
export function WhatsAppIcon({ size = 24 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityLabel="WhatsApp">
      <Circle cx="24" cy="24" r="22" fill={WHATSAPP_GREEN} />
      <Path
        d="M24 10.5c-7.5 0-13.5 6-13.5 13.5 0 2.5.7 4.9 1.9 6.9L10.5 37.5l6.8-1.8c2 1.1 4.2 1.7 6.7 1.7 7.5 0 13.5-6 13.5-13.5S31.500 10.500 24 10.500z"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <Path
        d="M19.200 17.200c-.4-.9-.8-.9-1.200-.9h-1c-.4 0-.9.1-1.400.7-.5.600-1.800 1.800-1.800 4.300s1.800 5 2.100 5.300c.3.400 3.600 5.700 8.800 7.700 4.300 1.700 5.200 1.300 6.100 1.200.9-.1 3-1.200 3.400-2.400.4-1.200.4-2.200.3-2.400-.1-.2-.5-.4-1-.6s-3-1.500-3.500-1.700c-.5-.2-.8-.3-1.200.2-.4.600-1.400 1.700-1.700 2-.3.400-.6.400-1.100.1-.5-.2-2.200-.8-4.100-2.500-1.500-1.400-2.500-3-2.800-3.500-.3-.5 0-.8.200-1 .2-.2.500-.6.800-.9.200-.3.300-.5.500-.8.200-.3.100-.6 0-.8-.1-.2-1.100-2.700-1.500-3.700z"
        fill="#FFFFFF"
      />
    </Svg>
  );
}
