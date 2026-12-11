import React from 'react';
import { View, StyleSheet } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

/**
 * Renders LinearGradient as an absolute childless background layer inside a
 * standard View so padding, flex layout, and child views are never clipped or
 * collapsed by react-native-linear-gradient on iOS Fabric interop.
 */
const GradientBox = ({
  colors,
  start,
  end,
  locations,
  style,
  children,
}) => {
  const flatStyle = StyleSheet.flatten(style) || {};
  const radiusStyle = {};
  if (flatStyle.borderRadius != null) {
    radiusStyle.borderRadius = flatStyle.borderRadius;
  }
  if (flatStyle.borderTopLeftRadius != null) {
    radiusStyle.borderTopLeftRadius = flatStyle.borderTopLeftRadius;
  }
  if (flatStyle.borderTopRightRadius != null) {
    radiusStyle.borderTopRightRadius = flatStyle.borderTopRightRadius;
  }
  if (flatStyle.borderBottomLeftRadius != null) {
    radiusStyle.borderBottomLeftRadius = flatStyle.borderBottomLeftRadius;
  }
  if (flatStyle.borderBottomRightRadius != null) {
    radiusStyle.borderBottomRightRadius = flatStyle.borderBottomRightRadius;
  }

  return (
    <View style={style}>
      <LinearGradient
        colors={colors}
        start={start}
        end={end}
        locations={locations}
        style={[StyleSheet.absoluteFillObject, radiusStyle]}
        pointerEvents="none"
      />
      {children}
    </View>
  );
};

export default GradientBox;
