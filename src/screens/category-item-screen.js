import React, { useEffect, useState, useRef, useCallback, memo } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  SafeAreaView,
  ActivityIndicator,
  Animated,
  Platform,
  StyleSheet,
  StatusBar,
} from 'react-native';
// import { firestore } from '../firebase-config';
import firestore, { increment } from '@react-native-firebase/firestore';
import { useDispatch, useSelector } from 'react-redux';
import { addItemToCart, removeItemFromCart } from '../features/cart-slice';
import Toast from '../components/toast';
import appTheme from '../abTheme';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Icon2 from 'react-native-vector-icons/MaterialIcons';
import LinearGradient from 'react-native-linear-gradient';

const CategoryItem = memo(({ item, onQuantityChange, cartItem }) => {
  const currentQuantity = cartItem?.quantity || 0;
  const isDerived = item.itemType === 'derived';
  const price = item.sellingPrice || item.price || 0;
  const [expanded, setExpanded] = useState(false);
  const [loadingItemId, setLoadingItemId] = useState(null);
  const [isAddLoading, setIsAddLoading] = useState(false);
  const isShortShelfLife = 
    item.allowZeroOrder === true || 
    item.allowZeroOrder === 'true' || 
    item.shelfLife === 'S' || 
    item.hideStockInMobile === true || 
    item.hideAvailability === true;

  const isItemLoading = loadingItemId === item.id;

  const toggleExpand = () => {
    setExpanded(!expanded);
  };

  return (
    <View style={styles.itemContainer}>
      <View style={styles.itemDetails}>
        <View style={styles.itemHeader}>
          <Text style={styles.itemTitle}>{item.title}</Text>
          {isDerived && (
            <View style={styles.derivedBadge}>
              <Text style={styles.derivedBadgeText}>Prepared</Text>
            </View>
          )}
        </View>
        
        <Text style={styles.itemBrand}>{item.brand || item.vendor || 'No brand'}</Text>
        
        {/* {isDerived && item.ingredients?.length > 0 && (
          <TouchableOpacity onPress={toggleExpand} activeOpacity={0.8}>
            <View style={styles.ingredientsHeader}>
              <Text style={styles.ingredientsTitle}>
                Ingredients ({item.ingredients.length})
              </Text>
              <Icon 
                name={expanded ? 'chevron-up' : 'chevron-down'} 
                size={20} 
                color={appTheme.colors.dark + '80'} 
              />
            </View>
            {expanded && (
              <View style={styles.ingredientsList}>
                {item.ingredients.map((ingredient, index) => (
                  <View key={index} style={styles.ingredientItem}>
                    <Text style={styles.ingredientName}>
                      • {ingredient.title}
                    </Text>
                    <Text style={styles.ingredientQuantity}>
                      {ingredient.quantityPerUnit} {ingredient.units} per unit
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </TouchableOpacity>
        )} */}

        {!isShortShelfLife && (
          <View style={styles.itemStats}>
            <Text style={styles.itemAvailable}>
              Available: {item.availableQuantity} {item.units}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.quantityControls}>
        {currentQuantity === 0 ? (
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => {
              onQuantityChange(item, 'increase');
            }}
            disabled={isAddLoading}
            activeOpacity={0.85}
          >
            {isAddLoading && isItemLoading ? (
              <View style={styles.addButtonGradient}>
                <ActivityIndicator size="small" color={appTheme.colors.white} />
              </View>
            ) : (
              <View style={styles.addButtonGradient}>
                <Icon name="cart-plus" size={18} color={appTheme.colors.white} />
                <Text style={styles.addButtonText}>Add</Text>
              </View>
            )}
          </TouchableOpacity>
        ) : (
          <View style={styles.quantityWrapper}>
            <TouchableOpacity
              style={styles.quantityButton}
              onPress={() => onQuantityChange(item, 'decrease')}
              disabled={isAddLoading}
              activeOpacity={0.75}
            >
              {isAddLoading ? (
                <ActivityIndicator size="small" color={appTheme.colors.white} />
              ) : (
                <Text style={styles.quantityButtonText}>−</Text>
              )}
            </TouchableOpacity>

            <Text style={styles.quantityText}>
              {isAddLoading ? (
                <ActivityIndicator size="small" color={appTheme.colors.white} />
              ) : (
                currentQuantity
              )}
            </Text>

            <TouchableOpacity
              style={styles.quantityButton}
              onPress={() => onQuantityChange(item, 'increase')}
              disabled={isAddLoading}
              activeOpacity={0.75}
            >
              {isAddLoading ? (
                <ActivityIndicator size="small" color={appTheme.colors.white} />
              ) : (
                <Text style={styles.quantityButtonText}>+</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
});

const CategoryItemsScreen = ({ route }) => {
  const { categoryId, categoryName } = route.params;
  const [items, setItems] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const { user } = useSelector(state => state.user);
  const { reduxItems } = useSelector(state => state.cart);
  const dispatch = useDispatch();
  const navigation = useNavigation();
  const userId = user?.id;
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const flatListRef = useRef(null);
  const scrollY = useRef(new Animated.Value(0)).current;

  const cartItemsCount = Object.values(reduxItems || {}).reduce(
    (sum, item) => sum + (item.quantity || 0),
    0
  );

  useEffect(() => {
    const fetchItems = async () => {
      try {
        // Fetch inventory items
        const inventoryItemsQuery = firestore()
          .collection('inventoryItems')
          .where('categoryId', '==', categoryId);

        // Fetch ingredients with showInMobile: true
        const ingredientsQuery = firestore()
          .collection('ingredients')
          .where('categoryId', '==', categoryId)
          .where('showInMobile', '==', true);

        const [inventorySnapshot, ingredientsSnapshot] = await Promise.all([
          inventoryItemsQuery.get(),
          ingredientsQuery.get()
        ]);

        const combinedItems = [];

        // Process inventory items (show all)
        if (!inventorySnapshot.empty) {
          inventorySnapshot.forEach(doc => {
            const data = doc.data() || {};
            combinedItems.push({
              ...data,
              id: data.id ?? doc.id,
              refId: doc.id,
              collection: 'inventoryItems',
            });
          });
        }

        // Process ingredients (only showInMobile: true)
        if (!ingredientsSnapshot.empty) {
          ingredientsSnapshot.forEach(doc => {
            const data = doc.data() || {};
            combinedItems.push({
              ...data,
              id: data.id ?? doc.id,
              refId: doc.id,
              collection: 'ingredients',
            });
          });
        }

        if (combinedItems.length === 0) {
          showToast('No items found for this category');
        }

        setItems(combinedItems);
      } catch (error) {
        console.error('Error fetching items:', error);
        showToast('Failed to fetch items. Please try again.');
      } finally {
        setIsLoading(false);
      }
    };

    fetchItems();
  }, [categoryId]);

  const showToast = (message) => {
    setToastMessage(message);
    setToastVisible(true);
    setTimeout(() => setToastVisible(false), 3000);
  };

  const filteredItems = React.useMemo(() => 
    items.filter(item =>
      item.title.toLowerCase().includes(searchQuery.toLowerCase())
    ),
    [items, searchQuery]
  );

  const handleQuantityChange = useCallback(async (item, action) => {
    if (!userId) {
      showToast('Session expired. Please login again.');
      return;
    }

    const itemKey = item.id ?? item.refId;
    const targetDocId = item.refId || item.id;
    const safeReduxItems = reduxItems || {};
    const currentQuantity = safeReduxItems[itemKey]?.quantity || 0;
    const parsedAvailable = Number(item.availableQuantity);
    const availableQuantity = Number.isFinite(parsedAvailable) ? parsedAvailable : 0;
    const allowZeroOrder =
      item.allowZeroOrder === true ||
      item.allowZeroOrder === 'true' ||
      item.shelfLife === 'S';

    let newQuantity = action === 'increase' ? currentQuantity + 1 : currentQuantity - 1;

    // Validate quantity bounds
    if (!allowZeroOrder && newQuantity > availableQuantity) {
      showToast('Maximum available quantity reached');
      return;
    } else if (newQuantity < 0) {
      newQuantity = 0;
    }

    const delta = newQuantity - currentQuantity;
    const updatedAvailableQuantity = availableQuantity - delta;

    try {
      // Firestore batch update
      const batch = firestore().batch();
      const itemRef = firestore().collection(item.collection || 'inventoryItems').doc(targetDocId);

      batch.update(itemRef, {
        availableQuantity: updatedAvailableQuantity,
        soldQuantity: increment(delta),
      });

      await batch.commit();

      // Update local item list state
      setItems(prevItems =>
        prevItems.map(i =>
          (i.id ?? i.refId) === itemKey
            ? {
                ...i,
                availableQuantity: updatedAvailableQuantity,
                soldQuantity: (Number(i.soldQuantity) || 0) + delta,
              }
            : i
        )
      );

      const updatedItemPayload = Object.fromEntries(
        Object.entries({
          ...item,
          id: itemKey,
          quantity: newQuantity,
          availableQuantity: updatedAvailableQuantity,
        }).filter(([, val]) => val !== undefined)
      );

      // Update Redux cart state
      if (newQuantity === 0) {
        dispatch(removeItemFromCart(itemKey));
      } else {
        dispatch(addItemToCart(updatedItemPayload));
      }

      // Build updated cart object
      const updatedCart = { ...safeReduxItems };
      if (newQuantity === 0) {
        delete updatedCart[itemKey];
      } else {
        updatedCart[itemKey] = updatedItemPayload;
      }

      // Update Firestore user cart
      await firestore().collection('userCart').doc(userId).set(updatedCart);

      // Show appropriate toast
      if (newQuantity === 1 && action === 'increase') {
        showToast('Item added to cart!');
      } else if (newQuantity === 0 && action === 'decrease') {
        showToast('Item removed from cart.');
      }
    } catch (error) {
      console.error('Error updating item:', error?.code, error?.message, error);
      const reason = error?.code ? ` (${error.code})` : '';
      showToast(`Failed to update quantity${reason}. Please try again.`);
    }
  }, [reduxItems, dispatch, userId]);
  

  const renderItem = useCallback(({ item }) => (
    <CategoryItem
      item={item}
      onQuantityChange={handleQuantityChange}
      cartItem={(reduxItems || {})[item.id ?? item.refId]}
      // isAddLoading={isAddLoading}
    />
  ), [reduxItems, handleQuantityChange]);

  const FloatingCartButton = () => {
    const translateY = scrollY.interpolate({
      inputRange: [0, 50],
      outputRange: [0, 100],
      extrapolate: 'clamp',
    });

    return (
      <Animated.View style={[styles.floatingCartContainer,
      //  { transform: [{ translateY }] }
       ]}>
        <TouchableOpacity
          style={styles.floatingCartButton}
          onPress={() => navigation.navigate('CartScreen')}
          activeOpacity={0.9}
        >
          <LinearGradient
            colors={[appTheme.colors.primary, appTheme.colors.primary]}
            // style={styles.floatingCartGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
          >
            <View style={styles.floatingCartGradient}>
              <View style={styles.cartContentContainer}>
                <Icon name="cart" size={24} color={appTheme.colors.white} />
                {cartItemsCount > 0 && (
                  <View style={styles.floatingCartBadge}>
                    <Text style={styles.floatingCartBadgeText}>{cartItemsCount}</Text>
                  </View>
                )}
              </View>
              {/* <View style={styles.cartTotalContainer}>
                <Text style={styles.cartTotalText}>
                  ₹{Object.values(reduxItems).reduce(
                    (sum, item) => sum + ((item.sellingPrice || item.price || 0) * (item.quantity || 0)),
                    0
                  ).toFixed(2)}
                </Text>
              </View> */}
            </View>
          </LinearGradient>
        </TouchableOpacity>
      </Animated.View>
    );
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={appTheme.colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <LinearGradient
        colors={[appTheme.colors.primary, appTheme.colors.secondary]}
        style={styles.header}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
      >
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          activeOpacity={0.8}
        >
          <Icon2
            name="arrow-back"
            size={20}
            color={appTheme.colors.white}
          />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{categoryName}</Text>
      </LinearGradient>

      <View style={styles.container}>
        <View style={styles.searchContainer}>
          <Icon
            name="magnify"
            size={20}
            color="#8C948A"
            style={styles.searchIcon}
          />
          <TextInput
            style={styles.searchInput}
            placeholder="Search items..."
            placeholderTextColor="#9CA3AF"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Icon name="close-circle" size={18} color="#9CA3AF" />
            </TouchableOpacity>
          )}
        </View>

        <Animated.FlatList
          ref={flatListRef}
          data={filteredItems}
          renderItem={renderItem}
          keyExtractor={item => item.refId}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          onScroll={Animated.event(
            [{ nativeEvent: { contentOffset: { y: scrollY } } }],
            { useNativeDriver: true }
          )}
          scrollEventThrottle={16}
          removeClippedSubviews={false}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Icon name="food-off" size={48} color={appTheme.colors.dark + '50'} />
              <Text style={styles.emptyText}>
                {isLoading ? 'Loading items...' : 'No items found'}
              </Text>
            </View>
          }
        />
      </View>

      <FloatingCartButton />
      <Toast message={toastMessage} visible={toastVisible} />
    </View>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FAF7EA',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FAF7EA',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 28) + 10 : 50,
    paddingBottom: 14,
    paddingHorizontal: 16,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
  },
  headerTitle: {
    flex: 1,
    fontSize: 20,
    fontWeight: '700',
    color: appTheme.colors.white,
    marginLeft: 12,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    flex: 1,
    backgroundColor: '#FAF7EA',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: appTheme.colors.white,
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 8,
    borderRadius: 24,
    paddingHorizontal: 16,
    height: 46,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.05)',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 0,
    height: '100%',
    color: appTheme.colors.dark,
    fontSize: 15,
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 100,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 100,
  },
  emptyText: {
    marginTop: 16,
    fontSize: 16,
    color: appTheme.colors.dark + '80',
  },
  itemContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: appTheme.colors.white,
    paddingHorizontal: 16,
    paddingVertical: 15,
    marginBottom: 11,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(205, 165, 65, 0.14)',
    elevation: 2,
    shadowColor: '#2D240C',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
  itemDetails: {
    flex: 1,
    marginRight: 14,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginBottom: 3,
  },
  itemTitle: {
    fontSize: 16,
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
  itemIngredients: {
    fontSize: 12,
    color: appTheme.colors.dark + '60',
    marginBottom: 4,
    fontStyle: 'italic',
  },
  itemStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  itemAvailable: {
    fontSize: 12.5,
    color: '#6B7280',
  },
  itemPrice: {
    fontSize: 16,
    fontWeight: 'bold',
    color: appTheme.colors.primary,
  },
  lowStock: {
    marginTop: 4,
    fontSize: 12,
    color: appTheme.colors.accent,
    fontWeight: 'bold',
  },
  quantityControls: {
    alignItems: 'center',
  },
  addButton: {
    borderRadius: 20,
    overflow: 'hidden',
    elevation: 2,
  },
  addButtonGradient: {
    backgroundColor: appTheme.colors.secondary,
    paddingHorizontal: 16,
    height: 38,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonText: {
    color: appTheme.colors.white,
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 6,
  },
  quantityWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: appTheme.colors.primary,
    borderRadius: 20,
    height: 38,
    overflow: 'hidden',
    elevation: 2,
  },
  quantityButton: {
    width: 36,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  quantityButtonText: {
    color: appTheme.colors.white,
    fontSize: 19,
    fontWeight: '700',
    lineHeight: 22,
  },
  quantityText: {
    minWidth: 26,
    textAlign: 'center',
    fontSize: 15,
    color: appTheme.colors.white,
    fontWeight: '700',
  },
  floatingCartContainer: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    zIndex: 999,
  },
  floatingCartButton: {
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
  },
  floatingCartGradient: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartContentContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    // paddingVertical: 12,
    // paddingHorizontal: 20,
  },
  cartIconContainer: {
    position: 'relative',
    marginRight: 12,
  },
  floatingCartBadge: {
    position: 'absolute',
    top: -8,
    right: -8,
    backgroundColor: appTheme.colors.accent,
    borderRadius: 12,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  floatingCartBadgeText: {
    color: appTheme.colors.white,
    fontSize: 12,
    fontWeight: 'bold',
  },
  cartTotalContainer: {
    marginLeft: 12,
    paddingLeft: 12,
    borderLeftWidth: 1,
    borderLeftColor: appTheme.colors.white + '80',
  },
  cartTotalText: {
    color: appTheme.colors.white,
    fontSize: 16,
    fontWeight: 'bold',
  },
  ingredientsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
    paddingVertical: 4,
  },
  ingredientsTitle: {
    fontSize: 12,
    color: appTheme.colors.dark + '80',
    fontWeight: '500',
  },
  ingredientsList: {
    marginBottom: 8,
    paddingLeft: 8,
  },
  ingredientItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  ingredientName: {
    fontSize: 12,
    color: appTheme.colors.dark + '60',
    flex: 1,
  },
  ingredientQuantity: {
    fontSize: 12,
    color: appTheme.colors.dark + '60',
    marginLeft: 8,
  },
});

export default CategoryItemsScreen;