import React, { useEffect, useState, useRef, useCallback, memo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Platform,
  StyleSheet,
  StatusBar,
} from 'react-native';
import { FlatList } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
// import { firestore } from '../firebase-config';
import firestore from '@react-native-firebase/firestore';
import { useDispatch, useSelector } from 'react-redux';
import { addItemToCart, removeItemFromCart } from '../features/cart-slice';
import {
  beginCartSync,
  endCartSync,
  isCartSyncInFlight,
  markLocalCartNonEmpty,
  clearLocalCartNonEmpty,
  waitForCartSync,
} from '../features/cartSyncState';
import Toast from '../components/toast';
import appTheme from '../abTheme';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Icon2 from 'react-native-vector-icons/MaterialIcons';
import GradientBox from '../components/GradientBox';

const CategoryItem = memo(({ item, onQuantityChange, cartItem }) => {
  const currentQuantity = cartItem?.quantity || 0;
  const isDerived = item.itemType === 'derived';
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
  const parsedAvailable = Number(item.availableQuantity);
  const availableQuantity = Number.isFinite(parsedAvailable) ? Math.max(0, parsedAvailable) : 0;
  const isIncreaseDisabled = !allowZeroOrder && availableQuantity <= 0;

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

        {!isShortShelfLife && (
          <View style={styles.itemStats}>
            <Text style={styles.itemAvailable}>
              Available: {availableQuantity} {item.units}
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
            activeOpacity={0.85}
          >
            <View style={styles.addButtonGradient}>
              <Icon name="cart-plus" size={18} color={appTheme.colors.white} />
              <Text style={styles.addButtonText}>Add</Text>
            </View>
          </TouchableOpacity>
        ) : (
          <View style={styles.quantityWrapper}>
            <TouchableOpacity
              style={styles.quantityButton}
              onPress={() => onQuantityChange(item, 'decrease')}
              activeOpacity={0.75}
            >
              <Text style={styles.quantityButtonText}>−</Text>
            </TouchableOpacity>

            <Text style={styles.quantityText}>{currentQuantity}</Text>

            <TouchableOpacity
              style={[
                styles.quantityButton,
                isIncreaseDisabled && styles.quantityButtonDisabled,
              ]}
              onPress={() => onQuantityChange(item, 'increase')}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.quantityButtonText,
                  isIncreaseDisabled && styles.quantityButtonTextDisabled,
                ]}
              >
                +
              </Text>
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
  const insets = useSafeAreaInsets();
  const headerTopPadding =
    Math.max(
      insets.top,
      Platform.OS === 'android' ? StatusBar.currentHeight || 28 : 20,
    ) + 10;
  const floatingBottom = Math.max(insets.bottom, 16) + 16;
  const listBottomPadding = Math.max(insets.bottom, 16) + 96;
  const userId = user?.id;
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const flatListRef = useRef(null);
  const latestReduxItemsRef = useRef(reduxItems || {});
  const latestItemsMapRef = useRef({});
  const pendingDeltaRef = useRef({});
  const flushingRef = useRef({});
  const toastTimerRef = useRef(null);
  const hasLoadedOnceRef = useRef(false);
  const isMountedRef = useRef(true);
  const confirmedSnapshotRef = useRef({});

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    latestReduxItemsRef.current = reduxItems || {};
  }, [reduxItems]);

  useEffect(() => {
    const map = {};
    items.forEach(entry => {
      const key = entry.id ?? entry.refId;
      if (key !== undefined && key !== null) {
        map[key] = entry;
      }
    });
    latestItemsMapRef.current = map;
  }, [items]);

  const showToast = useCallback((message) => {
    setToastMessage(message);
    setToastVisible(true);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => setToastVisible(false), 2500);
  }, []);

  const cartItemsCount = Object.values(reduxItems || {}).reduce(
    (sum, item) => sum + (item.quantity || 0),
    0
  );

  const fetchCategoryItems = useCallback(async ({ showEmptyToast = true, useCache = true } = {}) => {
    if (!categoryId) {
      if (isMountedRef.current) setIsLoading(false);
      return;
    }

    const sortCombined = list =>
      [...list].sort((a, b) => {
        const cmp = String(a?.title || '').localeCompare(String(b?.title || ''));
        if (cmp !== 0) return cmp;
        return String(a?.refId ?? a?.id ?? '').localeCompare(String(b?.refId ?? b?.id ?? ''));
      });

    const mapCombined = (inventorySnapshot, ingredientsSnapshot) => {
      const combined = [];
      if (inventorySnapshot && !inventorySnapshot.empty) {
        inventorySnapshot.forEach(doc => {
          const data = doc.data() || {};
          combined.push({
            ...data,
            id: data.id ?? doc.id,
            refId: doc.id,
            collection: 'inventoryItems',
          });
        });
      }
      if (ingredientsSnapshot && !ingredientsSnapshot.empty) {
        ingredientsSnapshot.forEach(doc => {
          const data = doc.data() || {};
          combined.push({
            ...data,
            id: data.id ?? doc.id,
            refId: doc.id,
            collection: 'ingredients',
          });
        });
      }
      return sortCombined(combined);
    };

    try {
      const inventoryItemsQuery = firestore()
        .collection('inventoryItems')
        .where('categoryId', '==', categoryId);

      const ingredientsQuery = firestore()
        .collection('ingredients')
        .where('categoryId', '==', categoryId)
        .where('showInMobile', '==', true);

      // Show locally cached items only on initial open so background refreshes never flash old stock
      let servedFromCache = false;
      if (useCache) {
        try {
          const [cachedInv, cachedIng] = await Promise.all([
            inventoryItemsQuery.get({ source: 'cache' }),
            ingredientsQuery.get({ source: 'cache' }),
          ]);
          if (!isMountedRef.current) return;
          const isAnyFlushing = Object.values(flushingRef.current).some(Boolean);
          const cachedItems = mapCombined(cachedInv, cachedIng);
          if (cachedItems.length > 0 && !isAnyFlushing && !isCartSyncInFlight()) {
            setItems(cachedItems);
            setIsLoading(false);
            hasLoadedOnceRef.current = true;
            servedFromCache = true;
          }
        } catch (cacheErr) {
          // Cache miss is expected on first visit
        }
      }

      const [inventorySnapshot, ingredientsSnapshot] = await Promise.all([
        inventoryItemsQuery.get(),
        ingredientsQuery.get(),
      ]);

      if (!isMountedRef.current) return;
      const isAnyFlushingNow = Object.values(flushingRef.current).some(Boolean);
      if (isAnyFlushingNow || isCartSyncInFlight()) return;

      const combinedItems = mapCombined(inventorySnapshot, ingredientsSnapshot);

      if (showEmptyToast && combinedItems.length === 0 && !servedFromCache) {
        showToast('No items found for this category');
      }

      if (combinedItems.length > 0 || !servedFromCache) {
        setItems(combinedItems);
      }
      hasLoadedOnceRef.current = true;
    } catch (error) {
      console.error('Error fetching items:', error);
      if (showEmptyToast && isMountedRef.current && !hasLoadedOnceRef.current) {
        showToast('Failed to fetch items. Please try again.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [categoryId, showToast]);

  useEffect(() => {
    hasLoadedOnceRef.current = false;
    setIsLoading(true);
    fetchCategoryItems({ showEmptyToast: true, useCache: true });
  }, [categoryId, fetchCategoryItems]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', async () => {
      if (isCartSyncInFlight()) {
        await waitForCartSync();
      }
      if (!isMountedRef.current) return;
      const isActivelyFlushing = Object.values(flushingRef.current).some(Boolean);
      if (hasLoadedOnceRef.current && !isActivelyFlushing) {
        fetchCategoryItems({ showEmptyToast: false, useCache: false });
      }
    });
    return unsubscribe;
  }, [navigation, fetchCategoryItems]);

  const filteredItems = React.useMemo(() => 
    items.filter(item =>
      item.title.toLowerCase().includes(searchQuery.toLowerCase())
    ),
    [items, searchQuery]
  );

  const flushQuantityChange = useCallback(async (itemKey, fallbackItem) => {
    if (flushingRef.current[itemKey]) return;
    flushingRef.current[itemKey] = true;
    beginCartSync();

    try {
      while ((pendingDeltaRef.current[itemKey] || 0) !== 0) {
        const deltaToCommit = pendingDeltaRef.current[itemKey];
        pendingDeltaRef.current[itemKey] = 0;

        const currentCart = latestReduxItemsRef.current || {};
        const liveItem = latestItemsMapRef.current[itemKey] || fallbackItem;
        const targetDocId = liveItem.refId || liveItem.id;

        const sanitizedCart = Object.fromEntries(
          Object.entries(currentCart).map(([k, v]) => [
            k,
            Object.fromEntries(Object.entries(v || {}).filter(([, val]) => val !== undefined)),
          ])
        );

        await firestore().runTransaction(async tx => {
          if (targetDocId) {
            const itemRef = firestore()
              .collection(liveItem.collection || 'inventoryItems')
              .doc(targetDocId);
            const itemSnap = await tx.get(itemRef);
            if (itemSnap.exists) {
              const data = itemSnap.data() || {};
              const rawAvail = Number(data.availableQuantity);
              const serverAvail = Number.isFinite(rawAvail) ? Math.max(0, rawAvail) : 0;
              const rawSold = Number(data.soldQuantity);
              const serverSold = Number.isFinite(rawSold) ? Math.max(0, rawSold) : 0;
              const itemAllowZero =
                data.allowZeroOrder === true ||
                data.allowZeroOrder === 'true' ||
                data.shelfLife === 'S' ||
                liveItem.allowZeroOrder === true ||
                liveItem.allowZeroOrder === 'true' ||
                liveItem.shelfLife === 'S';

              if (deltaToCommit > 0 && !itemAllowZero && serverAvail < deltaToCommit) {
                throw new Error('OUT_OF_STOCK');
              }

              const nextAvail = Math.max(0, serverAvail - deltaToCommit);
              const nextSold = Math.max(0, serverSold + deltaToCommit);
              tx.update(itemRef, {
                availableQuantity: nextAvail,
                soldQuantity: nextSold,
              });
            }
          }

          tx.set(firestore().collection('userCart').doc(userId), sanitizedCart);
        });

        // Preserve committed state as new rollback baseline before any subsequent taps
        confirmedSnapshotRef.current[itemKey] = {
          prevCart: currentCart,
          prevItem: latestItemsMapRef.current[itemKey] || fallbackItem,
        };
      }
      delete confirmedSnapshotRef.current[itemKey];
    } catch (error) {
      console.error('Error updating item:', error?.code, error?.message, error);
      pendingDeltaRef.current[itemKey] = 0;
      const snapshotBeforeFlush = confirmedSnapshotRef.current[itemKey];
      delete confirmedSnapshotRef.current[itemKey];
      if (snapshotBeforeFlush) {
        const { prevCart, prevItem } = snapshotBeforeFlush;
        latestReduxItemsRef.current = prevCart;
        if (prevCart[itemKey]) {
          dispatch(addItemToCart(prevCart[itemKey]));
        } else {
          dispatch(removeItemFromCart(itemKey));
        }
        if (prevItem) {
          const syncedPrevItem =
            error?.message === 'OUT_OF_STOCK'
              ? { ...prevItem, availableQuantity: 0 }
              : prevItem;
          latestItemsMapRef.current[itemKey] = syncedPrevItem;
          setItems(prevItems =>
            prevItems.map(i => ((i.id ?? i.refId) === itemKey ? syncedPrevItem : i))
          );
        }
      }
      if (error?.message === 'OUT_OF_STOCK') {
        showToast('Maximum available quantity reached');
      } else {
        const reason = error?.code ? ` (${error.code})` : '';
        showToast(`Failed to update quantity${reason}. Please try again.`);
      }
    } finally {
      flushingRef.current[itemKey] = false;
      endCartSync();
    }
  }, [dispatch, userId, showToast]);

  const handleQuantityChange = useCallback((item, action) => {
    if (!userId) {
      showToast('Session expired. Please login again.');
      return;
    }

    const itemKey = item.id ?? item.refId;
    const safeReduxItems = latestReduxItemsRef.current || {};
    const liveItem = latestItemsMapRef.current[itemKey] || item;
    const currentQuantity = Number(safeReduxItems[itemKey]?.quantity || 0);
    const parsedAvailable = Number(liveItem.availableQuantity);
    const availableQuantity = Number.isFinite(parsedAvailable) ? Math.max(0, parsedAvailable) : 0;
    const allowZeroOrder =
      liveItem.allowZeroOrder === true ||
      liveItem.allowZeroOrder === 'true' ||
      liveItem.shelfLife === 'S';

    let newQuantity = action === 'increase' ? currentQuantity + 1 : currentQuantity - 1;
    if (newQuantity < 0) {
      newQuantity = 0;
    }

    const stepDelta = newQuantity - currentQuantity;
    if (stepDelta === 0) return;

    // Only enforce stock limit when increasing; decreasing restores stock and must always work
    if (stepDelta > 0 && !allowZeroOrder && stepDelta > availableQuantity) {
      showToast('Maximum available quantity reached');
      return;
    }

    if (!flushingRef.current[itemKey] && !confirmedSnapshotRef.current[itemKey]) {
      confirmedSnapshotRef.current[itemKey] = {
        prevCart: safeReduxItems,
        prevItem: liveItem,
      };
    }

    const updatedAvailableQuantity = Math.max(0, availableQuantity - stepDelta);
    const updatedItemState = {
      ...liveItem,
      availableQuantity: updatedAvailableQuantity,
      soldQuantity: Math.max(0, (Number(liveItem.soldQuantity) || 0) + stepDelta),
    };

    latestItemsMapRef.current[itemKey] = updatedItemState;
    setItems(prevItems =>
      prevItems.map(i =>
        (i.id ?? i.refId) === itemKey ? updatedItemState : i
      )
    );

    const updatedItemPayload = Object.fromEntries(
      Object.entries({
        ...updatedItemState,
        id: itemKey,
        quantity: newQuantity,
        availableQuantity: updatedAvailableQuantity,
      }).filter(([, val]) => val !== undefined)
    );

    const updatedCart = { ...safeReduxItems };
    if (newQuantity === 0) {
      delete updatedCart[itemKey];
      dispatch(removeItemFromCart(itemKey));
      if (Object.keys(updatedCart).length === 0) {
        clearLocalCartNonEmpty();
      }
    } else {
      updatedCart[itemKey] = updatedItemPayload;
      markLocalCartNonEmpty();
      dispatch(addItemToCart(updatedItemPayload));
    }
    latestReduxItemsRef.current = updatedCart;

    if (newQuantity === 1 && action === 'increase') {
      showToast('Item added to cart!');
    } else if (newQuantity === 0 && action === 'decrease') {
      showToast('Item removed from cart.');
    }

    pendingDeltaRef.current[itemKey] = (pendingDeltaRef.current[itemKey] || 0) + stepDelta;
    flushQuantityChange(itemKey, updatedItemState);
  }, [dispatch, userId, showToast, flushQuantityChange]);
  

  const renderItem = useCallback(({ item }) => (
    <CategoryItem
      item={item}
      onQuantityChange={handleQuantityChange}
      cartItem={(reduxItems || {})[item.id ?? item.refId]}
      // isAddLoading={isAddLoading}
    />
  ), [reduxItems, handleQuantityChange]);

  const renderFloatingCartButton = () => (
    <View style={[styles.floatingCartContainer, { bottom: floatingBottom }]}>
      <TouchableOpacity
        style={styles.floatingCartButton}
        onPress={() => navigation.navigate('CartScreen')}
        activeOpacity={0.9}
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
        </View>
      </TouchableOpacity>
    </View>
  );

  const renderScreenHeader = () => (
    <GradientBox
      colors={[appTheme.colors.primary, appTheme.colors.secondary]}
      style={[styles.header, { paddingTop: headerTopPadding }]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
    >
      <TouchableOpacity
        onPress={() => navigation.goBack()}
        style={styles.backButton}
        activeOpacity={0.8}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <Icon2
          name="arrow-back"
          size={20}
          color={appTheme.colors.white}
        />
      </TouchableOpacity>
      <Text style={styles.headerTitle} numberOfLines={1}>{categoryName || 'Items'}</Text>
    </GradientBox>
  );

  if (isLoading) {
    return (
      <View style={styles.safeArea}>
        <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
        {renderScreenHeader()}
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={appTheme.colors.primary} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      {renderScreenHeader()}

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

        <FlatList
          ref={flatListRef}
          data={filteredItems}
          renderItem={renderItem}
          keyExtractor={item => String(item.refId || item.id)}
          style={styles.flatList}
          contentContainerStyle={[styles.listContainer, { paddingBottom: listBottomPadding }]}
          showsVerticalScrollIndicator={true}
          bounces={true}
          alwaysBounceVertical={true}
          scrollEnabled={true}
          contentInsetAdjustmentBehavior="never"
          removeClippedSubviews={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={16}
          maxToRenderPerBatch={16}
          windowSize={15}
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

      {renderFloatingCartButton()}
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
    paddingBottom: 14,
    paddingHorizontal: 16,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    zIndex: 2,
  },
  flatList: {
    flex: 1,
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
  quantityButtonDisabled: {
    backgroundColor: '#B5BEB3',
  },
  quantityButtonText: {
    color: appTheme.colors.white,
    fontSize: 19,
    fontWeight: '700',
    lineHeight: 22,
  },
  quantityButtonTextDisabled: {
    color: '#EEF2EC',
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
    backgroundColor: appTheme.colors.primary,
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
