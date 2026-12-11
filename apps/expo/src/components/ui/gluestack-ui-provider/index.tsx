import React, { useEffect } from 'react';
import { Appearance, View, type ViewProps } from 'react-native';
import { OverlayProvider } from '@gluestack-ui/core/overlay/creator';
import { ToastProvider } from '@gluestack-ui/core/toast/creator';

export type ModeType = 'light' | 'dark' | 'system';

export function GluestackUIProvider({
  mode = 'system',
  ...props
}: {
  mode?: ModeType;
  children?: React.ReactNode;
  style?: ViewProps['style'];
}) {
  useEffect(() => {
    // RN's override vocabulary is 'light' | 'dark' | 'auto' | 'unspecified' —
    // there is no 'system'. Passing 'system' is stored verbatim as the
    // *current* scheme by Appearance.getColorScheme(), so useColorScheme()
    // stops returning 'dark' while NativeWind (which only reacts to change
    // events) keeps the last real value — the palette and the CSS tokens
    // desync (white fields on a dark screen). 'auto' resets the override
    // and follows the system.
    Appearance.setColorScheme(mode === 'system' ? 'auto' : mode);
  }, [mode]);

  return (
    <View
      style={[
        { flex: 1, height: '100%', width: '100%' },
        props.style,
      ]}
    >
      <OverlayProvider>
        <ToastProvider>{props.children}</ToastProvider>
      </OverlayProvider>
    </View>
  );
}
