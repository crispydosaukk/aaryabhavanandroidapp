import React, { useEffect, useState, useRef } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  FlatList, 
  TouchableOpacity, 
  Image, 
  ActivityIndicator, 
  Animated, 
  SafeAreaView,
  Platform,
  StatusBar,
} from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
// import { firestore } from '../firebase-config';
import firestore, { increment } from '@react-native-firebase/firestore';
import { addItemToCart, removeItemFromCart, setCartData } from '../features/cart-slice';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import NetInfo from '@react-native-community/netinfo';
import appTheme from '../abTheme';
import LinearGradient from 'react-native-linear-gradient';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import CartItem from './cartItem';
import CustomDialog from '../components/CustomDialog';

const stripUndefined = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;
  return Object.fromEntries(
    Object.entries(obj).filter(([, val]) => val !== undefined)
  );
};
import { useNavigation } from '@react-navigation/native';

const CartScreen = () => {
  const dispatch = useDispatch();
  const navigation= useNavigation()
  const { reduxItems } = useSelector(state => state.cart);
  const { user } = useSelector(state => state.user);
  const [cartItems, setCartItems] = useState([]);
  const [placeOrderClicked, setPlaceOrderClicked] = useState(false);
  const [fadeAnim] = useState(new Animated.Value(1));
  const [totalAmount, setTotalAmount] = useState(0);
  const [isOrderingEnabled, setIsOrderingEnabled] = useState(true);
  const [updatingItemId, setUpdatingItemId] = useState(null);
  const [dialog, setDialog] = useState({ visible: false });
  const latestCartRef = useRef(reduxItems || {});
  const pendingDeltaRef = useRef({});
  const flushingRef = useRef({});

  useEffect(() => {
    latestCartRef.current = reduxItems || {};
  }, [reduxItems]);

  const closeDialog = () => setDialog(prev => ({ ...prev, visible: false }));
  const showDialog = (cfg) => setDialog({ visible: true, ...cfg });

  useEffect(() => {
    if (!user?.id) return;
    const userCartRef = firestore().collection('userCart').doc(user.id);
    const cutoffTimeRef = firestore().collection('cutoffTime').doc('GCMLKWYcSCWKq0RvKrbB');
  
    const unsubscribeCart = userCartRef.onSnapshot(docSnapshot => {
      if (docSnapshot.exists) {
        const cartData = docSnapshot.data() || {};
        // Avoid overwriting local UI while rapid taps are actively flushing
        const isAnyFlushing = Object.values(flushingRef.current).some(Boolean);
        if (!isAnyFlushing) {
          const itemsArray = Object.values(cartData);
          setCartItems(itemsArray);
          calculateTotal(itemsArray);
          dispatch(setCartData(cartData));
        }
      } else {
        setCartItems([]);
        calculateTotal([]);
        dispatch(setCartData({}));
      }
    });
  
    const unsubscribeCutoff = cutoffTimeRef.onSnapshot(toggleDoc => {
      if (toggleDoc.exists) {
        setIsOrderingEnabled(toggleDoc.data().isCutoffEnabled);
      }
    });
  
    return () => {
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

  const flushQuantityChange = async (itemKey, snapshotBeforeFlush) => {
    if (flushingRef.current[itemKey]) return;
    flushingRef.current[itemKey] = true;

    try {
      while ((pendingDeltaRef.current[itemKey] || 0) !== 0) {
        const deltaToCommit = pendingDeltaRef.current[itemKey];
        pendingDeltaRef.current[itemKey] = 0;

        const currentCart = latestCartRef.current || {};
        const item = currentCart[itemKey];
        if (!item) break;

        const targetDocId = item.refId || item.id;
        const batch = firestore().batch();
        if (targetDocId) {
          const itemRef = firestore()
            .collection(item.collection || 'inventoryItems')
            .doc(targetDocId);
          batch.update(itemRef, {
            availableQuantity: increment(-deltaToCommit),
            soldQuantity: increment(deltaToCommit),
          });
        }

        const sanitizedCart = Object.fromEntries(
          Object.entries(currentCart).map(([k, v]) => [k, stripUndefined(v)])
        );
        const userCartRef = firestore().collection('userCart').doc(user.id);
        batch.set(userCartRef, sanitizedCart);

        await batch.commit();
      }
    } catch (error) {
      console.error('Update error:', error?.code, error?.message, error);
      // Fallback: still persist userCart so cart state stays consistent if stock doc differs
      try {
        const fallbackCart = Object.fromEntries(
          Object.entries(latestCartRef.current || {}).map(([k, v]) => [k, stripUndefined(v)])
        );
        await firestore().collection('userCart').doc(user.id).set(fallbackCart);
      } catch (cartError) {
        console.error('Fallback cart save error:', cartError?.code, cartError?.message, cartError);
        if (snapshotBeforeFlush) {
          latestCartRef.current = snapshotBeforeFlush;
          setCartItems(Object.values(snapshotBeforeFlush));
          dispatch(setCartData(snapshotBeforeFlush));
        }
        showDialog({
          type: 'error',
          title: 'Could Not Update',
          message: 'Please check your connection and try updating the quantity again.',
        });
      }
    } finally {
      flushingRef.current[itemKey] = false;
    }
  };

  const handleQuantityChange = (item, action) => {
    const itemKey = item.id ?? item.refId;
    const currentCart = latestCartRef.current || {};
    const liveItem = currentCart[itemKey] || item;
    const currentQuantity = parseInt(liveItem?.quantity || 0, 10);
    const parsedAvailable = Number(liveItem?.availableQuantity);
    const availableQuantity = Number.isFinite(parsedAvailable) ? parsedAvailable : 0;
    const allowZeroOrder =
      liveItem.allowZeroOrder === true ||
      liveItem.allowZeroOrder === 'true' ||
      liveItem.shelfLife === 'S';

    let newQuantity = action === 'increase' ? currentQuantity + 1 : currentQuantity - 1;
    if (newQuantity < 1) {
      newQuantity = 1;
    }

    const stepDelta = newQuantity - currentQuantity;
    if (stepDelta === 0) return;

    if (!allowZeroOrder && stepDelta > availableQuantity) {
      showDialog({
        type: 'warning',
        icon: 'package-variant-closed-remove',
        title: 'Stock Limit Reached',
        message: availableQuantity > 0
          ? `Only ${availableQuantity} more available in stock.`
          : 'No more stock available for this item.',
      });
      return;
    }

    const snapshotBeforeUpdate = currentCart;
    const updatedItem = stripUndefined({
      ...liveItem,
      id: itemKey,
      quantity: newQuantity,
      availableQuantity: availableQuantity - stepDelta,
    });

    const updatedCart = {
      ...currentCart,
      [itemKey]: updatedItem,
    };

    latestCartRef.current = updatedCart;
    setCartItems(Object.values(updatedCart));
    dispatch(addItemToCart(updatedItem));

    pendingDeltaRef.current[itemKey] = (pendingDeltaRef.current[itemKey] || 0) + stepDelta;
    flushQuantityChange(itemKey, snapshotBeforeUpdate);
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
            try {
              setUpdatingItemId(itemKey);
              pendingDeltaRef.current[itemKey] = 0;

              const currentCart = latestCartRef.current || {};
              const updatedCart = { ...currentCart };
              delete updatedCart[itemKey];

              latestCartRef.current = updatedCart;
              setCartItems(Object.values(updatedCart));
              dispatch(removeItemFromCart(itemKey));

              const batch = firestore().batch();
              const targetDocId = item.refId || item.id;
              if (targetDocId) {
                const itemRef = firestore()
                  .collection(item.collection || 'inventoryItems')
                  .doc(targetDocId);
                batch.update(itemRef, {
                  availableQuantity: increment(item.quantity || 0),
                  soldQuantity: increment(-(item.quantity || 0)),
                });
              }

              const sanitizedCart = Object.fromEntries(
                Object.entries(updatedCart).map(([k, v]) => [k, stripUndefined(v)])
              );
              const userCartRef = firestore().collection('userCart').doc(user.id);
              batch.set(userCartRef, sanitizedCart);

              await batch.commit();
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
            }
          },
        },
      ],
    });
  };
  

  const placeOrder = async () => {
    setPlaceOrderClicked(true);

    const state = await NetInfo.fetch();
    
    if (!isOrderingEnabled) {
      setPlaceOrderClicked(false);
      showDialog({
        type: 'warning',
        title: 'Ordering Disabled',
        message: 'Ordering is currently disabled. Please try again later.',
      });
      return;
    }

    if (!state.isConnected) {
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

    try {
      const currentDate = new Date().toISOString().split('T')[0];
      const ordersSnapshot = await firestore()
        .collection('invoices')
        .where('userId', '==', user.id)
        .where('createdAt', '>=', `${currentDate}T00:00:00.000Z`)
        .where('createdAt', '<=', `${currentDate}T23:59:59.999Z`)
        .get();

      let existingOrder = null;
      if (!ordersSnapshot.empty) {
        existingOrder = ordersSnapshot.docs[0];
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
        const existingOrderData = existingOrder.data();
        const updatedItems = [...existingOrderData.items, ...orderItems];
        const updatedTotalPrice = updatedItems.reduce(
          (total, item) => total + (item.price * item.quantity), 0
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
      latestCartRef.current = {};
      dispatch(setCartData({}));
      await firestore().collection('userCart').doc(user.id).delete();
      setCartItems([]);

    } catch (error) {
      console.error('Order error:', error?.code, error?.message, error);
      showDialog({
        type: 'error',
        title: 'Order Failed',
        message: 'Failed to place order. Please try again.',
      });
    } finally {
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

  const CartHeader = () => (
    <LinearGradient
      colors={[appTheme.colors.primary, appTheme.colors.secondary]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={styles.headerGradient}
    >
      <View style={styles.headerRow}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          activeOpacity={0.8}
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
    </LinearGradient>
  );

  const CartFooter = () =>
    cartItems.length > 0 ? (
      <View style={styles.footerContainer}>
        <TouchableOpacity
          style={styles.placeOrderButton}
          onPress={placeOrder}
          disabled={placeOrderClicked}
          activeOpacity={0.85}
        >
          <LinearGradient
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
          </LinearGradient>
        </TouchableOpacity>
      </View>
    ) : null;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <CartHeader />
      <FlatList
        data={cartItems}
        renderItem={renderItem}
        keyExtractor={item => String(item.id ?? item.refId)}
        ListEmptyComponent={() => (
          <View style={styles.emptyCartContainer}>
            <Icon name="cart-off" size={48} color={appTheme.colors.dark + '50'} />
            <Text style={styles.emptyCartText}>Your cart is empty</Text>
            <Text style={styles.emptyCartSubtext}>Add items to get started</Text>
          </View>
        )}
        contentContainerStyle={styles.listContainer}
        extraData={cartItems}
      />
      <CartFooter />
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
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 28) + 10 : 50,
    paddingBottom: 16,
    paddingHorizontal: 16,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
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
  },
});

export default CartScreen;