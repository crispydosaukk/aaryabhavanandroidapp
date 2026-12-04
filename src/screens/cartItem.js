import React, { useState } from 'react';
import { Animated, TouchableOpacity, View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import appTheme from '../abTheme';

const CartItem = ({
  item,
  currentQuantity,
  isUpdating,
  onQuantityChange,
  onRemove
}) => {
  const [fadeAnim] = useState(new Animated.Value(1));
  const isShortShelfLife =
    item.allowZeroOrder === true ||
    item.allowZeroOrder === 'true' ||
    item.shelfLife === 'S' ||
    item.hideStockInMobile === true ||
    item.hideAvailability === true;
  const allowZeroOrder =
    item.allowZeroOrder === true ||
    item.allowZeroOrder === 'true' ||
    item.shelfLife === 'S';
  const isIncreaseDisabled = !allowZeroOrder && Number(item.availableQuantity ?? 0) <= 0;

  const handleRemove = () => {
    onRemove(item);
  };

  return (
    <Animated.View style={[styles.itemContainer, { opacity: fadeAnim }]}>
      <View style={styles.itemDetails}>
        <View style={styles.itemHeader}>
          <Text style={styles.itemTitle}>{item.title}</Text>
          {item.itemType === 'derived' && (
            <View style={styles.derivedBadge}>
              <Text style={styles.derivedBadgeText}>Prepared</Text>
            </View>
          )}
        </View>
        <Text style={styles.itemBrand}>{item.brand || item.vendor || 'No brand'}</Text>
        {!isShortShelfLife && (
          <Text style={styles.itemStock}>
            Available: {item.availableQuantity} {item.units}
          </Text>
        )}
      </View>

      <View style={styles.rightContainer}>
        <View style={styles.quantityControls}>
          <TouchableOpacity
            style={[
              styles.decreaseButton,
              currentQuantity <= 1 && styles.decreaseButtonDisabled,
            ]}
            onPress={() => onQuantityChange(item, 'decrease')}
            disabled={currentQuantity <= 1}
            activeOpacity={0.75}
          >
            <Text
              style={[
                styles.decreaseButtonText,
                currentQuantity <= 1 && styles.disabledButtonText,
              ]}
            >
              −
            </Text>
          </TouchableOpacity>
          <Text style={styles.quantityText}>{currentQuantity}</Text>
          <TouchableOpacity
            style={[
              styles.increaseButton,
              isIncreaseDisabled && styles.increaseButtonDisabled,
            ]}
            onPress={() => onQuantityChange(item, 'increase')}
            disabled={isIncreaseDisabled}
            activeOpacity={0.75}
          >
            <Text style={styles.increaseButtonText}>+</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.removeButton}
          onPress={handleRemove}
          disabled={isUpdating}
          activeOpacity={0.75}
        >
          <Icon
            name="trash-can-outline"
            size={20}
            color={appTheme.colors.accent}
          />
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  itemContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: appTheme.colors.white,
    borderRadius: 18,
    marginBottom: 12,
    paddingHorizontal: 16,
    paddingVertical: 15,
    borderWidth: 1,
    borderColor: 'rgba(205, 165, 65, 0.16)',
    shadowColor: '#2D240C',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  itemDetails: {
    flex: 1,
    marginRight: 12,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginBottom: 3,
  },
  itemTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    color: '#1F2937',
    marginRight: 8,
  },
  derivedBadge: {
    backgroundColor: appTheme.colors.pastelPeach,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  derivedBadgeText: {
    fontSize: 11,
    color: appTheme.colors.secondary,
    fontWeight: '700',
  },
  itemBrand: {
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 2,
  },
  itemStock: {
    fontSize: 12.5,
    color: '#6B7280',
  },
  rightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  quantityControls: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#DCE5D3',
    backgroundColor: appTheme.colors.white,
    overflow: 'hidden',
  },
  decreaseButton: {
    width: 34,
    height: '100%',
    backgroundColor: '#FCE8E8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  decreaseButtonDisabled: {
    backgroundColor: '#FAF2F2',
  },
  decreaseButtonText: {
    fontSize: 18,
    color: '#D9383A',
    fontWeight: '700',
    lineHeight: 20,
  },
  disabledButtonText: {
    color: '#E4A8A8',
  },
  increaseButton: {
    width: 34,
    height: '100%',
    backgroundColor: appTheme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  increaseButtonDisabled: {
    backgroundColor: '#C8D6C3',
  },
  increaseButtonText: {
    fontSize: 18,
    color: appTheme.colors.white,
    fontWeight: '700',
    lineHeight: 20,
  },
  quantityText: {
    minWidth: 34,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '700',
    color: '#1F2937',
  },
  removeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#F3D2D2',
    backgroundColor: '#FFF8F8',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 10,
  },
});

export default CartItem;