import React, { useEffect, useState, useRef } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  Image, 
  ActivityIndicator, 
  Animated, 
  Platform,
  StatusBar,
} from 'react-native';
import { FlatList } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
// import { firestore } from '../firebase-config';
import firestore from '@react-native-firebase/firestore';
import { addItemToCart, removeItemFromCart, setCartData } from '../features/cart-slice';
import {
  beginCartSync,
  endCartSync,
  isCartSyncInFlight,
  markLocalCartNonEmpty,
  clearLocalCartNonEmpty,
  wasCartRecentlyAdded,
  waitForCartSync,
} from '../features/cartSyncState';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import NetInfo from '@react-native-community/netinfo';
import appTheme from '../abTheme';
import GradientBox from '../components/GradientBox';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import CartItem from './cartItem';
import CustomDialog from '../components/CustomDialog';
import Toast from '../components/toast';

const sortCartItems = (cartObj) =>
  Object.values(cartObj || {}).sort((a, b) => {
    const titleCmp = String(a?.title || '').localeCompare(String(b?.title || ''));
    if (titleCmp !== 0) return titleCmp;
    return String(a?.id ?? a?.refId ?? '').localeCompare(String(b?.id ?? b?.refId ?? ''));
  });

const stripUndefined = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;
  return Object.fromEntries(
    Object.entries(obj).filter(([, val]) => val !== undefined)
  );
};
import { useNavigation } from '@react-navigation/native';

const CartScreen = () => {
  const dispatch = useDispatch();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const headerTopPadding =
    Math.max(
      insets.top,
      Platform.OS === 'android' ? StatusBar.currentHeight || 28 : 20,
    ) + 10;
  const footerBottomPadding = Math.max(insets.bottom, 16) + 8;
  const { reduxItems } = useSelector(state => state.cart);
  const { user } = useSelector(state => state.user);
  const [cartItems, setCartItems] = useState(() => sortCartItems(reduxItems));
  const [placeOrderClicked, setPlaceOrderClicked] = useState(false);
  const [fadeAnim] = useState(new Animated.Value(1));
  const [totalAmount, setTotalAmount] = useState(0);
  const [isOrderingEnabled, setIsOrderingEnabled] = useState(true);
  const [updatingItemId, setUpdatingItemId] = useState(null);
  const [loading, setLoading] = useState(() => Object.keys(reduxItems || {}).length === 0);
  const [dialog, setDialog] = useState({ visible: false });
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const latestCartRef = useRef(reduxItems || {});
  const pendingDeltaRef = useRef({});
  const flushingRef = useRef({});
  const confirmedSnapshotRef = useRef({});
  const isCheckingOutRef = useRef(false);
  const toastTimerRef = useRef(null);

  useEffect(() => {
    latestCartRef.current = reduxItems || {};
    const list = sortCartItems(reduxItems);
    setCartItems(list);
    if (list.length > 0) {
      setLoading(false);
    }
  }, [reduxItems]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const closeDialog = () => setDialog(prev => ({ ...prev, visible: false }));
  const showDialog = (cfg) => setDialog({ visible: true, ...cfg });
  const showToast = (msg) => {
    setToastMessage(msg);
    setToastVisible(true);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastVisible(false), 2500);
  };

  useEffect(() => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    let isCancelled = false;
    const timeoutId = setTimeout(() => setLoading(false), 10000);
    const userCartRef = firestore().collection('userCart').doc(user.id);
    const cutoffTimeRef = firestore().collection('cutoffTime').doc('GCMLKWYcSCWKq0RvKrbB');

    const syncLiveAvailableStock = async (cartData) => {
      const entries = Object.entries(cartData || {});
      if (entries.length === 0) return;
      try {
        const refreshedEntries = await Promise.all(
          entries.map(async ([key, item]) => {
            const targetDocId = item?.refId || item?.id;
            if (!targetDocId) return [key, item];
            try {
              const snap = await firestore()
                .collection(item.collection || 'inventoryItems')
                .doc(targetDocId)
                .get();
              if (!snap.exists) return [key, item];
              const data = snap.data() || {};
              const rawAvail = Number(data.availableQuantity);
              const clampedAvail = Number.isFinite(rawAvail) ? Math.max(0, rawAvail) : 0;
              return [key, { ...item, availableQuantity: clampedAvail }];
            } catch (e) {
              return [key, item];
            }
          }),
        );
        if (isCancelled || isCheckingOutRef.current || isCartSyncInFlight()) return;
        const isAnyFlushing = Object.values(flushingRef.current).some(Boolean);
        if (isAnyFlushing || wasCartRecentlyAdded(1500)) return;
        const syncedCart = Object.fromEntries(refreshedEntries);
        const itemsArray = sortCartItems(syncedCart);
        setCartItems(itemsArray);
        calculateTotal(itemsArray);
        dispatch(setCartData(syncedCart));
      } catch (e) {
        // Non-fatal; keep existing cart display
      }
    };

    waitForCartSync().then(() => {
      if (isCancelled || isCartSyncInFlight()) return;
      const reduxSnapshot = latestCartRef.current || {};
      const hasReduxItems = Object.keys(reduxSnapshot).length > 0;
      if (hasReduxItems) {
        syncLiveAvailableStock(reduxSnapshot);
        return;
      }
      userCartRef
        .get({ source: 'cache' })
        .then(cachedDoc => {
          if (isCancelled || isCheckingOutRef.current || isCartSyncInFlight()) return;
          const isAnyFlushing = Object.values(flushingRef.current).some(Boolean);
          if (Object.keys(latestCartRef.current || {}).length > 0) return;
          if (cachedDoc.exists && !isAnyFlushing) {
            const cartData = cachedDoc.data() || {};
            const itemsArray = sortCartItems(cartData);
            if (itemsArray.length === 0) {
              setLoading(false);
              return;
            }
            setCartItems(itemsArray);
            calculateTotal(itemsArray);
            dispatch(setCartData(cartData));
            setLoading(false);
          } else if (!cachedDoc.exists) {
            setLoading(false);
          }
        })
        .catch(() => {});
    });
  
    const unsubscribeCart = userCartRef.onSnapshot(
      docSnapshot => {
        clearTimeout(timeoutId);
        if (isCancelled || isCheckingOutRef.current) return;
        const isAnyFlushing = Object.values(flushingRef.current).some(Boolean);
        if (isAnyFlushing || isCartSyncInFlight()) {
          setLoading(false);
          return;
        }
        const cartData = docSnapshot.exists ? docSnapshot.data() || {} : {};
        const itemsArray = sortCartItems(cartData);
        const isFromCache = Boolean(docSnapshot.metadata?.fromCache);
        const localCount = Object.keys(latestCartRef.current || {}).length;
        const hasLocalItems = localCount > 0;

        // Never let stale local Firestore cache overwrite newer Redux cart items
        if (isFromCache && hasLocalItems) {
          setLoading(false);
          return;
        }

        if (itemsArray.length === 0) {
          if (hasLocalItems && (wasCartRecentlyAdded() || isCartSyncInFlight())) {
            setLoading(false);
            return;
          }
          setLoading(false);
          setCartItems([]);
          calculateTotal([]);
          dispatch(setCartData({}));
          return;
        }

        // Guard against an earlier intermediate snapshot dropping just-added items
        if (wasCartRecentlyAdded(4000) && itemsArray.length < localCount) {
          setLoading(false);
          return;
        }

        setLoading(false);
        setCartItems(itemsArray);
        calculateTotal(itemsArray);
        dispatch(setCartData(cartData));
        if (!isFromCache) {
          syncLiveAvailableStock(cartData);
        }
      },
      error => {
        console.error('Cart snapshot error:', error);
        clearTimeout(timeoutId);
        setLoading(false);
      },
    );
  
    const unsubscribeCutoff = cutoffTimeRef.onSnapshot(
      toggleDoc => {
        if (toggleDoc.exists) {
          setIsOrderingEnabled(toggleDoc.data().isCutoffEnabled);
        }
      },
      error => {
        console.warn('Cutoff listener error:', error?.message);
      },
    );
  
    return () => {
      isCancelled = true;
      clearTimeout(timeoutId);
      unsubscribeCart();
      unsubscribeCutoff();
    };
  }, [user?.id]);
  

  // Fixed calculateTotal function to handle number conversion
  const calculateTotal = (items) => {
    const total = items.reduce((sum, item) => {
      // Ensure price is treated as a number
      const price = parseFloat(item.sellingPrice || item.price || 0);
      // Ensure quantity is treated as a number
      const quantity = parseInt(item.quantity || 0, 10);
      return sum + (price * quantity);
    }, 0);
    setTotalAmount(total);
  };

  // Update total whenever cartItems change
  useEffect(() => {
    calculateTotal(cartItems);
  }, [cartItems]);

  const updateFirestoreCart = async (updatedCart) => {
    try {
      const userCartRef = firestore().collection('userCart').doc(user.id);
      await userCartRef.set(updatedCart);
    } catch (error) {
      console.error('Error updating Firestore cart:', error);
      throw error;
    }
  };

  const flushQuantityChange = async (itemKey, fallbackItem) => {
    if (!user?.id || isCheckingOutRef.current || flushingRef.current[itemKey]) return;
    flushingRef.current[itemKey] = true;
    beginCartSync();

    try {
      while ((pendingDeltaRef.current[itemKey] || 0) !== 0 && !isCheckingOutRef.current) {
        const deltaToCommit = pendingDeltaRef.current[itemKey];
        pendingDeltaRef.current[itemKey] = 0;

        const currentCart = latestCartRef.current || {};
        const item = currentCart[itemKey] || fallbackItem;
        if (!item) break;

        const targetDocId = item.refId || item.id;
        const sanitizedCart = Object.fromEntries(
          Object.entries(currentCart).map(([k, v]) => [k, stripUndefined(v)])
        );
        const userCartRef = firestore().collection('userCart').doc(user.id);

        await firestore().runTransaction(async tx => {
          if (targetDocId) {
            const itemRef = firestore()
              .collection(item.collection || 'inventoryItems')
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
                item.allowZeroOrder === true ||
                item.allowZeroOrder === 'true' ||
                item.shelfLife === 'S';

              if (deltaToCommit > 0 && !itemAllowZero && serverAvail < deltaToCommit) {
                throw new Error('OUT_OF_STOCK');
              }

              tx.update(itemRef, {
                availableQuantity: Math.max(0, serverAvail - deltaToCommit),
                soldQuantity: Math.max(0, serverSold + deltaToCommit),
              });
            }
          }

          tx.set(userCartRef, sanitizedCart);
        });

        // Update rollback baseline after each committed step
        confirmedSnapshotRef.current[itemKey] = currentCart;
      }
      delete confirmedSnapshotRef.current[itemKey];
    } catch (error) {
      console.error('Update error:', error?.code, error?.message, error);
      if (isCheckingOutRef.current) return;
      pendingDeltaRef.current[itemKey] = 0;
      const lastConfirmedCart = confirmedSnapshotRef.current[itemKey];
      delete confirmedSnapshotRef.current[itemKey];
      if (error?.message === 'OUT_OF_STOCK') {
        if (lastConfirmedCart) {
          const updatedRollback = { ...lastConfirmedCart };
          if (updatedRollback[itemKey]) {
            updatedRollback[itemKey] = {
              ...updatedRollback[itemKey],
              availableQuantity: 0,
            };
          }
          latestCartRef.current = updatedRollback;
          setCartItems(sortCartItems(updatedRollback));
          dispatch(setCartData(updatedRollback));
        }
        showToast('Maximum available quantity reached');
        return;
      }
      // Fallback: still persist userCart so cart state stays consistent if stock doc differs
      try {
        const fallbackCart = Object.fromEntries(
          Object.entries(latestCartRef.current || {}).map(([k, v]) => [k, stripUndefined(v)])
        );
        await firestore().collection('userCart').doc(user.id).set(fallbackCart);
      } catch (cartError) {
        console.error('Fallback cart save error:', cartError?.code, cartError?.message, cartError);
        if (lastConfirmedCart) {
          latestCartRef.current = lastConfirmedCart;
          setCartItems(sortCartItems(lastConfirmedCart));
          dispatch(setCartData(lastConfirmedCart));
        }
        showDialog({
          type: 'error',
          title: 'Could Not Update',
          message: 'Please check your connection and try updating the quantity again.',
        });
      }
    } finally {
      flushingRef.current[itemKey] = false;
      endCartSync();
    }
  };

  const handleQuantityChange = (item, action) => {
    const itemKey = item.id ?? item.refId;
    const currentCart = latestCartRef.current || {};
    const liveItem = currentCart[itemKey] || item;
    const currentQuantity = parseInt(liveItem?.quantity || 0, 10);
    const parsedAvailable = Number(liveItem?.availableQuantity);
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
      confirmedSnapshotRef.current[itemKey] = currentCart;
    }

    const updatedItem = stripUndefined({
      ...liveItem,
      id: itemKey,
      quantity: newQuantity,
      availableQuantity: Math.max(0, availableQuantity - stepDelta),
    });

    const updatedCart = { ...currentCart };
    if (newQuantity === 0) {
      delete updatedCart[itemKey];
      if (Object.keys(updatedCart).length === 0) {
        clearLocalCartNonEmpty();
      }
      latestCartRef.current = updatedCart;
      setCartItems(sortCartItems(updatedCart));
      dispatch(removeItemFromCart(itemKey));
    } else {
      updatedCart[itemKey] = updatedItem;
      markLocalCartNonEmpty();
      latestCartRef.current = updatedCart;
      setCartItems(sortCartItems(updatedCart));
      dispatch(addItemToCart(updatedItem));
    }

    pendingDeltaRef.current[itemKey] = (pendingDeltaRef.current[itemKey] || 0) + stepDelta;
    flushQuantityChange(itemKey, liveItem);
  };

  const removeFromCart = (item) => {
    const itemKey = item.id ?? item.refId;
    showDialog({
      type: 'danger',
      icon: 'trash-can-outline',
      title: 'Remove Item',
      message: `Remove ${item.title} from your cart?`,
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            beginCartSync();
            try {
              setUpdatingItemId(itemKey);
              pendingDeltaRef.current[itemKey] = 0;
              delete confirmedSnapshotRef.current[itemKey];

              const currentCart = latestCartRef.current || {};
              const updatedCart = { ...currentCart };
              delete updatedCart[itemKey];
              if (Object.keys(updatedCart).length === 0) {
                clearLocalCartNonEmpty();
              }

              latestCartRef.current = updatedCart;
              setCartItems(sortCartItems(updatedCart));
              dispatch(removeItemFromCart(itemKey));

              const targetDocId = item.refId || item.id;
              const sanitizedCart = Object.fromEntries(
                Object.entries(updatedCart).map(([k, v]) => [k, stripUndefined(v)])
              );
              const userCartRef = firestore().collection('userCart').doc(user.id);
              const restoreQty = Math.max(0, Number(item.quantity) || 0);

              await firestore().runTransaction(async tx => {
                if (targetDocId) {
                  const itemRef = firestore()
                    .collection(item.collection || 'inventoryItems')
                    .doc(targetDocId);
                  const itemSnap = await tx.get(itemRef);
                  if (itemSnap.exists) {
                    const data = itemSnap.data() || {};
                    const rawAvail = Number(data.availableQuantity);
                    const serverAvail = Number.isFinite(rawAvail) ? Math.max(0, rawAvail) : 0;
                    const rawSold = Number(data.soldQuantity);
                    const serverSold = Number.isFinite(rawSold) ? Math.max(0, rawSold) : 0;
                    tx.update(itemRef, {
                      availableQuantity: Math.max(0, serverAvail + restoreQty),
                      soldQuantity: Math.max(0, serverSold - restoreQty),
                    });
                  }
                }
                tx.set(userCartRef, sanitizedCart);
              });
            } catch (error) {
              console.error('Remove error:', error?.code, error?.message, error);
              // Fallback: still remove from userCart even if inventory doc update failed
              try {
                const cleanCart = Object.fromEntries(
                  Object.entries(latestCartRef.current || {}).map(([k, v]) => [k, stripUndefined(v)])
                );
                await firestore().collection('userCart').doc(user.id).set(cleanCart);
              } catch (cartErr) {
                showDialog({
                  type: 'error',
                  title: 'Remove Failed',
                  message: 'Failed to remove item. Please try again.',
                });
              }
            } finally {
              setUpdatingItemId(null);
              endCartSync();
            }
          },
        },
      ],
    });
  };
  

  const placeOrder = async () => {
    if (placeOrderClicked || isCheckingOutRef.current) return;
    if (!user?.id) {
      showDialog({
        type: 'error',
        title: 'Session Expired',
        message: 'Please log in again before placing your order.',
      });
      return;
    }

    setPlaceOrderClicked(true);

    let state = null;
    try {
      state = await Promise.race([
        NetInfo.fetch(),
        new Promise(resolve => setTimeout(() => resolve(null), 3000)),
      ]);
    } catch (netErr) {
      state = null;
    }

    if (!isOrderingEnabled) {
      setPlaceOrderClicked(false);
      showDialog({
        type: 'warning',
        title: 'Ordering Disabled',
        message: 'Ordering is currently disabled. Please try again later.',
      });
      return;
    }

    if (state && state.isConnected === false) {
      setPlaceOrderClicked(false);
      showDialog({
        type: 'error',
        icon: 'wifi-off',
        title: 'No Connection',
        message: 'Please check your internet connection.',
      });
      return;
    }

    if (cartItems.length === 0) {
      setPlaceOrderClicked(false);
      showDialog({
        type: 'info',
        icon: 'cart-outline',
        title: 'Empty Cart',
        message: 'Please add items to your cart.',
      });
      return;
    }

    isCheckingOutRef.current = true;
    try {
      const currentDate = new Date().toISOString().split('T')[0];
      let existingOrder = null;

      try {
        const ordersSnapshot = await firestore()
          .collection('invoices')
          .where('userId', '==', user.id)
          .where('createdAt', '>=', `${currentDate}T00:00:00.000Z`)
          .where('createdAt', '<=', `${currentDate}T23:59:59.999Z`)
          .get();

        if (!ordersSnapshot.empty) {
          existingOrder = ordersSnapshot.docs[0];
        }
      } catch (indexErr) {
        console.warn('Invoices date range query fallback:', indexErr?.message);
        const userInvoicesSnap = await firestore()
          .collection('invoices')
          .where('userId', '==', user.id)
          .get();

        existingOrder =
          userInvoicesSnap.docs.find(d => {
            const c = d.data()?.createdAt;
            return typeof c === 'string' && c.startsWith(currentDate);
          }) || null;
      }

      const orderItems = cartItems.map(item => stripUndefined({
        id: item.id ?? item.refId,
        refId: item.refId || item.id,
        collection: item.collection || 'inventoryItems',
        title: item.title,
        brand: item.brand || item.vendor,
        price: item.sellingPrice ?? item.price ?? 0,
        quantity: item.quantity,
        units: item.units,
        itemType: item.itemType,
        ingredients: item.ingredients || [],
        availableQuantityAtOrder: item.availableQuantity,
        categoryId: item.categoryId,
        allowZeroOrder: item.allowZeroOrder === true || item.allowZeroOrder === 'true' || item.shelfLife === 'S'
      }));

      if (existingOrder) {
        const existingOrderData = existingOrder.data() || {};
        const prevItems = Array.isArray(existingOrderData.items) ? existingOrderData.items : [];
        const updatedItems = [...prevItems, ...orderItems];
        const updatedTotalPrice = updatedItems.reduce(
          (total, item) => total + ((Number(item.price) || 0) * (Number(item.quantity) || 0)), 0
        );

        await firestore().collection('invoices').doc(existingOrder.id).update({
          items: updatedItems,
          totalPrice: updatedTotalPrice,
          updatedAt: new Date().toISOString(),
        });

        showDialog({
          type: 'success',
          title: 'Order Updated',
          message: 'Your order has been updated successfully!',
        });
      } else {
        const invoiceData = stripUndefined({
          userId: user.id,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          name: user.name,
          restaurantName: user.restaurantName,
          email: user.email,
          phone: user.phone,
          address: user.address,
          items: orderItems, // Using the new structure above
          orderStatus: 'pending',
          deliveryCharges: 0,
          tax: 0,
          totalPrice: totalAmount,
          // Optional metadata:
          originalCart: cartItems.map(stripUndefined), // Full cart snapshot if needed
          cutoffTimeEnabled: isOrderingEnabled // For audit
        });
        console.log(JSON.stringify(invoiceData), "its invioice data");
        await firestore().collection('invoices').add(invoiceData);
        showDialog({
          type: 'success',
          title: 'Order Placed',
          message: 'Your order has been placed successfully!',
        });
      }

      // Clear cart after successful order
      clearLocalCartNonEmpty();
      pendingDeltaRef.current = {};
      latestCartRef.current = {};
      dispatch(setCartData({}));
      setCartItems([]);
      await firestore().collection('userCart').doc(user.id).delete().catch(() => {});

    } catch (error) {
      console.error('Order error:', error?.code, error?.message, error);
      showDialog({
        type: 'error',
        title: 'Order Failed',
        message: 'Failed to place order. Please try again.',
      });
    } finally {
      isCheckingOutRef.current = false;
      setPlaceOrderClicked(false);
    }
  };

  const renderItem = ({ item }) => {
    const itemKey = item.id ?? item.refId;
    const currentQuantity = parseInt((reduxItems || {})[itemKey]?.quantity ?? item.quantity ?? 0, 10);
    const isUpdating = updatingItemId === itemKey;

    return (
      <CartItem
        item={item}
        currentQuantity={currentQuantity}
        isUpdating={isUpdating}
        onQuantityChange={handleQuantityChange}
        onRemove={removeFromCart}
      />
    );
  };

  const renderCartHeader = () => (
    <GradientBox
      colors={[appTheme.colors.primary, appTheme.colors.secondary]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={[styles.headerGradient, { paddingTop: headerTopPadding }]}
    >
      <View style={styles.headerRow}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          activeOpacity={0.8}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <MaterialIcons name="arrow-back" size={20} color="white" />
        </TouchableOpacity>
        <View style={styles.headerContainer}>
          <Text style={styles.headerTitle}>Your Cart</Text>
          <Text style={styles.itemCount}>
            {cartItems.length} {cartItems.length === 1 ? 'item' : 'items'}
          </Text>
        </View>
      </View>
    </GradientBox>
  );

  const renderCartFooter = () =>
    cartItems.length > 0 ? (
      <View style={[styles.footerContainer, { paddingBottom: footerBottomPadding }]}>
        <TouchableOpacity
          style={styles.placeOrderButton}
          onPress={placeOrder}
          disabled={placeOrderClicked}
          activeOpacity={0.85}
        >
          <GradientBox
            colors={[appTheme.colors.primary, appTheme.colors.secondary]}
            style={styles.placeOrderGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
          >
            {placeOrderClicked ? (
              <ActivityIndicator size="small" color={appTheme.colors.white} />
            ) : (
              <Text style={styles.placeOrderButtonText}>PLACE ORDER</Text>
            )}
          </GradientBox>
        </TouchableOpacity>
      </View>
    ) : null;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      {renderCartHeader()}
      {loading ? (
        <View style={styles.emptyCartContainer}>
          <ActivityIndicator size="large" color={appTheme.colors.primary} />
        </View>
      ) : (
        <FlatList
          data={cartItems}
          renderItem={renderItem}
          keyExtractor={item => String(item.id ?? item.refId)}
          style={styles.flatList}
          showsVerticalScrollIndicator={true}
          bounces={true}
          alwaysBounceVertical={true}
          scrollEnabled={true}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="never"
          ListEmptyComponent={() => (
            <View style={styles.emptyCartContainer}>
              <Icon name="cart-off" size={48} color={appTheme.colors.dark + '50'} />
              <Text style={styles.emptyCartText}>Your cart is empty</Text>
              <Text style={styles.emptyCartSubtext}>Add items to get started</Text>
              <TouchableOpacity
                style={styles.continueShoppingButton}
                onPress={() => navigation.goBack()}
                activeOpacity={0.85}
              >
                <MaterialIcons name="arrow-back" size={18} color={appTheme.colors.white} />
                <Text style={styles.continueShoppingText}>Back to Shopping</Text>
              </TouchableOpacity>
            </View>
          )}
          contentContainerStyle={[styles.listContainer, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}
          extraData={cartItems}
        />
      )}
      {renderCartFooter()}
      <Toast message={toastMessage} visible={toastVisible} />
      <CustomDialog
        visible={dialog.visible}
        type={dialog.type}
        icon={dialog.icon}
        title={dialog.title}
        message={dialog.message}
        buttons={dialog.buttons}
        onClose={closeDialog}
      />
    </View>
  );
};


const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF7EA',
  },
  headerGradient: {
    paddingBottom: 16,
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerContainer: {
    flex: 1,
    marginLeft: 14,
  },
  headerTitle: {
    fontSize: 21,
    fontWeight: '700',
    color: appTheme.colors.white,
    marginBottom: 2,
  },
  itemCount: {
    fontSize: 13.5,
    color: 'rgba(255, 255, 255, 0.85)',
  },
  listContainer: {
    padding: 16,
    flexGrow: 1,
  },
  footerContainer: {
    backgroundColor: appTheme.colors.white,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: Platform.OS === 'android' ? 22 : 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.06)',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  placeOrderButton: {
    borderRadius: 24,
    overflow: 'hidden',
  },
  placeOrderGradient: {
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
  },
  placeOrderButtonText: {
    color: appTheme.colors.white,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  emptyCartContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 64,
  },
  emptyCartText: {
    fontSize: 19,
    fontWeight: '700',
    color: appTheme.colors.dark,
    marginTop: 12,
    marginBottom: 6,
  },
  emptyCartSubtext: {
    fontSize: 14.5,
    color: appTheme.colors.dark + '80',
    marginBottom: 20,
  },
  continueShoppingButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: appTheme.colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 24,
    gap: 8,
  },
  continueShoppingText: {
    color: appTheme.colors.white,
    fontSize: 14.5,
    fontWeight: '700',
  },
});

export default CartScreen;
