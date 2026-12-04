import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSelector } from 'react-redux';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import appTheme from '../abTheme';

const CartIcon = () => {
  const navigation = useNavigation();
  const { reduxItems } = useSelector(state => state.cart);
  const itemCount = Object.keys(reduxItems || {}).length;

  return (
    <TouchableOpacity
      style={styles.cartContainer}
      onPress={() => navigation.navigate('CartScreen')}
      activeOpacity={0.8}
    >
      <View style={styles.iconBox}>
        <MaterialIcons
          name="shopping-cart"
          size={22}
          color={appTheme.colors.white}
        />
        {itemCount > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {itemCount > 99 ? '99+' : itemCount}
            </Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  cartContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    right: -5,
    top: -5,
    backgroundColor: appTheme.colors.accent,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: appTheme.colors.white,
    elevation: 3,
  },
  badgeText: {
    color: appTheme.colors.white,
    fontSize: 10,
    fontWeight: '700',
  },
});

export default CartIcon;
