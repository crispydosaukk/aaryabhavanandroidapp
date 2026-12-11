import React, {useEffect, useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ActivityIndicator,
  Platform,
  Linking,
  StatusBar,
  RefreshControl,
} from 'react-native';
import {FlatList, GestureHandlerRootView, ScrollView} from 'react-native-gesture-handler';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import firestore from '@react-native-firebase/firestore';
import {useSelector} from 'react-redux';
import appTheme from '../abTheme';
import moment from 'moment';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import RNFS from 'react-native-fs';
import XLSX from 'xlsx';
import RNHTMLtoPDF from 'react-native-html-to-pdf';
import { 
  check, 
  request, 
  PERMISSIONS, 
  RESULTS, 
  openSettings 
} from 'react-native-permissions';
import CustomDialog from '../components/CustomDialog';

const ORDERS_CACHE_PREFIX = 'orders_cache_v1_';

const OrderHistoryScreen = () => {
  const {user} = useSelector(state => state.user);
  const insets = useSafeAreaInsets();
  const headerTopPadding =
    Math.max(
      insets.top,
      Platform.OS === 'android' ? StatusBar.currentHeight || 28 : 20,
    ) + 10;
  const listBottomPadding = Math.max(insets.bottom, 16) + 96;
  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sortBy, setSortBy] = useState('newest');
  const [filterStatus, setFilterStatus] = useState('all');
  const [dialog, setDialog] = useState({ visible: false });

  const closeDialog = () => setDialog(prev => ({ ...prev, visible: false }));
  const showDialog = (cfg) => setDialog({ visible: true, ...cfg });

  const getOrderTimeMs = val => {
    if (!val) return 0;
    if (typeof val === 'string') return new Date(val).getTime() || 0;
    if (typeof val?.toMillis === 'function') return val.toMillis();
    if (typeof val?.toDate === 'function') return val.toDate().getTime();
    if (typeof val?._seconds === 'number') return val._seconds * 1000;
    return 0;
  };

  const mapAndSortOrders = snapshot =>
    snapshot.docs
      .map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          formattedDate: formatDate(data.createdAt),
          timestamp: data.updatedAt || data.createdAt,
        };
      })
      .sort((a, b) => getOrderTimeMs(b.createdAt || b.timestamp) - getOrderTimeMs(a.createdAt || a.timestamp));

  useEffect(() => {
    if (!user?.id) {
      setLoading(false);
      return;
    }

    let isCancelled = false;
    let receivedSnapshot = false;
    const cacheKey = `${ORDERS_CACHE_PREFIX}${user.id}`;
    const invoicesQuery = firestore()
      .collection('invoices')
      .where('userId', '==', user.id);

    // 1. Hydrate immediately from AsyncStorage so My Orders opens without waiting
    AsyncStorage.getItem(cacheKey)
      .then(cachedJson => {
        if (isCancelled || !cachedJson) return;
        const parsed = JSON.parse(cachedJson);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setOrders(parsed);
          setLoading(false);
        }
      })
      .catch(() => {});

    // 2. Also warm from Firestore offline cache
    invoicesQuery
      .get({ source: 'cache' })
      .then(cachedSnap => {
        if (!isCancelled && cachedSnap && !cachedSnap.empty) {
          const list = mapAndSortOrders(cachedSnap);
          setOrders(list);
          setLoading(false);
        }
      })
      .catch(() => {});

    // 3. Fallback direct server read if listener takes >4s
    const directFallbackTimer = setTimeout(() => {
      if (isCancelled || receivedSnapshot) return;
      invoicesQuery
        .get()
        .then(snap => {
          if (isCancelled || receivedSnapshot) return;
          const list = mapAndSortOrders(snap);
          setOrders(list);
          setLoading(false);
          AsyncStorage.setItem(cacheKey, JSON.stringify(list)).catch(() => {});
        })
        .catch(() => {
          if (!isCancelled) setLoading(false);
        });
    }, 4000);

    const unsubscribe = invoicesQuery.onSnapshot(
      ordersSnapshot => {
        if (isCancelled) return;
        receivedSnapshot = true;
        clearTimeout(directFallbackTimer);
        const list = mapAndSortOrders(ordersSnapshot);
        setOrders(list);
        setLoading(false);
        setRefreshing(false);
        AsyncStorage.setItem(cacheKey, JSON.stringify(list)).catch(() => {});
      },
      error => {
        console.error('Error fetching orders:', error);
        if (!isCancelled) {
          clearTimeout(directFallbackTimer);
          setLoading(false);
          setRefreshing(false);
        }
      },
    );

    return () => {
      isCancelled = true;
      clearTimeout(directFallbackTimer);
      unsubscribe?.();
    };
  }, [user?.id]);

  const onRefreshOrders = async () => {
    if (!user?.id) return;
    setRefreshing(true);
    try {
      const snap = await firestore()
        .collection('invoices')
        .where('userId', '==', user.id)
        .get();
      setOrders(mapAndSortOrders(snap));
    } catch (error) {
      console.error('Error refreshing orders:', error);
    } finally {
      setRefreshing(false);
    }
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return 'N/A';

    let date;
    if (typeof timestamp === 'string') {
      date = new Date(timestamp);
    } else if (timestamp?.toDate) {
      date = timestamp.toDate();
    } else {
      return 'Invalid Date';
    }

    return moment(date).format('MMM D, YYYY');
  };

  const formatTime = (timestamp) => {
    if (!timestamp) return 'N/A';

    let date;
    if (typeof timestamp === 'string') {
      date = new Date(timestamp);
    } else if (timestamp?.toDate) {
      date = timestamp.toDate();
    } else {
      return 'Invalid Time';
    }

    return moment(date).format('h:mm A');
  };

  const checkAndRequestPermissions = async () => {
    if (Platform.OS === 'ios') {
      // iOS doesn't need explicit permission for PDF/Excel files saved to app's documents
      return true;
    } else {
      // For Android
      try {
        // Check for permission
        const permission = Platform.Version >= 33 
          ? PERMISSIONS.ANDROID.READ_MEDIA_IMAGES 
          : PERMISSIONS.ANDROID.WRITE_EXTERNAL_STORAGE;
        
        const result = await check(permission);
        
        if (result === RESULTS.GRANTED) {
          return true;
        }
        
        if (result === RESULTS.DENIED) {
          const requestResult = await request(permission);
          return requestResult === RESULTS.GRANTED;
        }
        
        if (result === RESULTS.BLOCKED) {
          showDialog({
            type: 'warning',
            icon: 'lock-outline',
            title: 'Permission Required',
            message: 'This app needs storage permissions to save files. Please enable them in your device settings.',
            buttons: [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Open Settings', onPress: () => openSettings() }
            ]
          });
          return false;
        }
        
        return false;
      } catch (error) {
        console.error('Permission check error:', error);
        return false;
      }
    }
  };

  const getDownloadPath = (fileName, extension) => {
    if (Platform.OS === 'ios') {
      // For iOS, save to the app's documents directory
      return `${RNFS.DocumentDirectoryPath}/${fileName}.${extension}`;
    } else {
      // For Android, save to the Downloads directory
      return `${RNFS.DownloadDirectoryPath}/${fileName}.${extension}`;
    }
  };

  const shareFile = async (filePath) => {
    try {
      if (Platform.OS === 'ios') {
        // For iOS, we need to use the share functionality
        const options = {
          url: `file://${filePath}`,
          type: filePath.endsWith('pdf') ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        };
        
        // You would need to add a share library like react-native-share
        // await Share.open(options);
        
        // As a fallback, just show an alert with the file location
        showDialog({
          type: 'success',
          icon: 'file-check-outline',
          title: 'File Saved',
          message: `File saved to: ${filePath}`,
        });
      } else {
        // For Android, just show a notification
        showDialog({
          type: 'success',
          icon: 'file-download-outline',
          title: 'Download Complete',
          message: 'File saved to your Downloads folder.',
        });
      }
    } catch (error) {
      console.error('Error sharing file:', error);
    }
  };
  
  // Updated PDF generation function
  const getBase64Image = async () => {
    const imagePath =
      Platform.OS === 'android'
        ? `${RNFS.MainBundlePath}/assets/abLogo.png` // Fallback, may not work
        : `${RNFS.MainBundlePath}/abLogo.png`;
  
    // Try fallback if in development
    const devPath = `${RNFS.DocumentDirectoryPath}/abLogo.png`; // Copy asset manually if needed
  
    try {
      const base64 = await RNFS.readFile(imagePath, 'base64');
      return `data:image/png;base64,${base64}`;
    } catch (error) {
      console.warn('Failed to read image:', error);
      return null;
    }
  };
// Enhanced PDF generation function with logo and better alignment
const generatePDF = async (order) => {
  const hasPermission = await checkAndRequestPermissions();
  if (!hasPermission) return;
  
  const fileName = `Order_${order.id.slice(-6)}`;
  
  // Base64 placeholder for company logo - replace this with your actual logo
  // You can convert your logo to base64 using online tools
  const logoBase64 = getBase64Image()
  
  // Create HTML content for the PDF with improved styling and logo
  const htmlContent = `
    <html>
    <head>
      <style>
        @page {
          margin: 0.5cm;
        }
        body { 
          font-family: 'Helvetica', Arial, sans-serif; 
          margin: 0;
          padding: 20px;
          color: #333;
        }
        .container {
          max-width: 800px;
          margin: 0 auto;
        }
        .header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-bottom: 20px;
          border-bottom: 2px solid #366732;
          margin-bottom: 20px;
        }
        .logo-container {
          width: 180px;
        }
        .logo {
          width: 100%;
          height: auto;
        }
        .order-info {
          text-align: right;
        }
        h1 { 
          color: #366732; 
          margin: 0 0 5px 0;
          font-size: 24px;
        }
        .invoice-id {
          font-size: 16px;
          color: #666;
          margin: 0;
        }
        .status { 
          display: inline-block; 
          padding: 5px 10px; 
          border-radius: 4px; 
          color: white; 
          background-color: ${getStatusColor(order.orderStatus)};
          text-transform: uppercase;
          font-size: 12px;
          font-weight: bold;
        }
        .info-row {
          margin-bottom: 5px;
          display: flex;
          justify-content: space-between;
        }
        .info-label {
          font-weight: bold;
          color: #666;
        }
        .info-value {
          text-align: right;
        }
        .section {
          margin-bottom: 25px;
        }
        h2 {
          color: #366732;
          font-size: 18px;
          border-bottom: 1px solid #ddd;
          padding-bottom: 5px;
          margin-bottom: 15px;
        }
        .items-table {
          width: 100%;
          border-collapse: collapse;
          margin: 15px 0;
        }
        .items-table th {
          background-color: #f3f3f3;
          text-align: left;
          padding: 10px;
          font-weight: bold;
          border-bottom: 1px solid #ddd;
        }
        .items-table td {
          padding: 10px;
          border-bottom: 1px solid #eee;
        }
        .items-table tr:last-child td {
          border-bottom: none;
        }
        .address-box {
          background-color: #f9f9f9;
          padding: 15px;
          border-radius: 5px;
          border-left: 4px solid #366732;
        }
        .notes-box {
          background-color: #fff9e6;
          padding: 15px;
          border-radius: 5px;
          border-left: 4px solid #f68422;
        }
        .footer {
          margin-top: 30px;
          padding-top: 20px;
          border-top: 1px solid #eee;
          font-size: 12px;
          color: #999;
          text-align: center;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <div class="logo-container">
          
          </div>
          <div class="order-info">
            <p class="invoice-id">ID: #${order.id.slice(-6).toUpperCase()}</p>
          </div>
        </div>
        
        <div class="section">
          <div class="info-row">
            <span class="info-label">Date:</span>
            <span class="info-value">${moment(order.createdAt).format('MMMM D, YYYY [at] h:mm A')}</span>
          </div>
          <div class="info-row">
            <span class="info-label">Status:</span>
            <span class="status">${order.orderStatus}</span>
          </div>
          ${order.updatedAt ? `
          <div class="info-row">
            <span class="info-label">Last Updated:</span>
            <span class="info-value">${moment(order.updatedAt).format('MMMM D, YYYY [at] h:mm A')}</span>
          </div>
          ` : ''}
        </div>
        
        <div class="section">
          <h2>Order Items</h2>
          <table class="items-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Brand</th>
                <th>Quantity</th>
              </tr>
            </thead>
            <tbody>
              ${order.items.map(item => `
                <tr>
                  <td>${item.title}</td>
                  <td>${item.brand || '-'}</td>
                  <td>${item.quantity} × ${item.units}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        
        ${order.deliveryAddress ? `
          <div class="section">
            <h2>Delivery Information</h2>
            <div class="address-box">
              ${order.deliveryAddress}
            </div>
          </div>
        ` : ''}
        
        ${order.notes ? `
          <div class="section">
            <h2>Special Instructions</h2>
            <div class="notes-box">
              ${order.notes}
            </div>
          </div>
        ` : ''}
        
        <div class="footer">
          <p>Thank you for your order! For any questions, please contact our support team.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  try {
    // Define options with proper file path handling
    const options = {
      html: htmlContent,
      fileName: fileName,
      directory: 'Download',
      base64: false,
      padding: 10,
    };

    // Generate the PDF
    const file = await RNHTMLtoPDF.convert(options);
    console.log('PDF file created at:', file.filePath);
    
    if (Platform.OS === 'android') {
      // For Android, verify if the file exists in the specified path
      const exists = await RNFS.exists(file.filePath);
      console.log('File exists:', exists);
      
      if (exists) {
        // Ensure the file is properly saved to Downloads for Android
        const androidDownloadPath = `${RNFS.DownloadDirectoryPath}/${fileName}.pdf`;
        
        // Copy the file to Downloads if it's not already there
        if (file.filePath !== androidDownloadPath) {
          try {
            await RNFS.copyFile(file.filePath, androidDownloadPath);
            console.log('File copied to:', androidDownloadPath);
            
            // Delete the original file to avoid duplicates
            await RNFS.unlink(file.filePath);
          } catch (copyError) {
            console.error('Error copying file:', copyError);
          }
        }
        
        // Dialog with a more specific message
        showDialog({
          type: 'success',
          icon: 'file-pdf-box',
          title: 'PDF Generated',
          message: `File saved to Downloads folder as "${fileName}.pdf"`,
          buttons: [
            { text: 'OK', style: 'cancel' },
            {
              text: 'Open Downloads',
              onPress: () => {
                // Opens Downloads folder on Android
                if (Platform.OS === 'android') {
                  Linking.openURL('content://com.android.externalstorage.documents/document/primary%3ADownload');
                }
              }
            }
          ]
        });
      } else {
        showDialog({
          type: 'error',
          title: 'Verification Failed',
          message: 'Failed to verify the PDF file was created. Please check app permissions.',
        });
      }
    } else {
      // For iOS
      const destinationPath = getDownloadPath(fileName, 'pdf');
      await RNFS.moveFile(file.filePath, destinationPath);
      shareFile(destinationPath);
    }
  } catch (error) {
    console.error('PDF generation error:', error);
    showDialog({
      type: 'error',
      title: 'PDF Error',
      message: 'Failed to generate PDF. Please try again.',
    });
  }
};
  
  const generateExcel = async (order) => {
    const hasPermission = await checkAndRequestPermissions();
    if (!hasPermission) return;
  
    const wsData = [
      ['Item', 'Brand', 'Quantity', 'Units'],
      ...order.items.map(item => [item.title, item.brand || '-', item.quantity, item.units]),
    ];
  
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Order Items');
  
    const wbout = XLSX.write(wb, {type: 'binary', bookType: 'xlsx'});
    
    const fileName = `Order_${order.id.slice(-6)}`;
    const filePath = getDownloadPath(fileName, 'xlsx');
  
    try {
      await RNFS.writeFile(filePath, wbout, 'ascii');
      shareFile(filePath);
    } catch (e) {
      console.error('Excel generation error:', e);
      showDialog({
        type: 'error',
        title: 'Excel Error',
        message: 'Failed to generate Excel file. Please try again.',
      });
    }
  };

  const getSortedOrders = () => {
    let sortedOrders = [...orders];

    if (filterStatus !== 'all') {
      sortedOrders = sortedOrders.filter(order => order.orderStatus === filterStatus);
    }

    return sortedOrders.sort((a, b) => {
      const timeA = getOrderTimeMs(a.createdAt || a.timestamp);
      const timeB = getOrderTimeMs(b.createdAt || b.timestamp);

      return sortBy === 'newest' ? timeB - timeA : timeA - timeB;
    });
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'pending': return '#FFA500'; // Orange
      case 'accepted': return '#366732'; // Using primary green
      case 'preparing': return '#f68422'; // Using secondary orange
      case 'ready': return '#366732'; // Using primary green
      case 'delivered': return '#4CAF50'; // Green
      case 'cancelled': return '#ee2327'; // Using accent red
      default: return '#808080'; // Gray
    }
  };

  const renderStatusFilter = () => (
    <ScrollView 
      horizontal 
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.statusFilterContainer}
    >
      {['all', 'pending', 'accepted', 'preparing', 'ready', 'delivered', 'cancelled'].map((status) => (
        <TouchableOpacity
          key={status}
          style={[
            styles.statusFilterButton,
            filterStatus === status && styles.activeStatusFilter,
            {borderColor: getStatusColor(status)}
          ]}
          onPress={() => setFilterStatus(status)}>
          <Text style={[
            styles.statusFilterText,
            filterStatus === status && styles.activeStatusFilterText,
          ]}>
            {status.charAt(0).toUpperCase() + status.slice(1)}
          </Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );

  const renderOrderItem = ({item}) => (
    <TouchableOpacity 
      style={styles.orderCard}
      onPress={() => {
        setSelectedOrder(item);
        setModalVisible(true);
      }}
    >
      <View style={styles.orderHeader}>
        <Text style={styles.orderId}>Order #{item.id.slice(-6).toUpperCase()}</Text>
        <View style={[styles.statusBadge, {backgroundColor: getStatusColor(item.orderStatus)}]}>
          <Text style={styles.statusBadgeText}>
            {item.orderStatus.charAt(0).toUpperCase() + item.orderStatus.slice(1)}
          </Text>
        </View>
      </View>

      <View style={styles.orderMeta}>
        <View style={styles.metaItem}>
          <Icon name="calendar" size={16} color="#808080" />
          <Text style={styles.metaText}>{formatDate(item.createdAt)}</Text>
        </View>
        <View style={styles.metaItem}>
          <Icon name="clock-outline" size={16} color="#808080" />
          <Text style={styles.metaText}>{formatTime(item.createdAt)}</Text>
        </View>
        <View style={styles.metaItem}>
          <Icon name="package-variant" size={16} color="#808080" />
          <Text style={styles.metaText}>{item.items.length} items</Text>
        </View>
      </View>

      <View style={styles.orderFooter}>
        <Text style={styles.viewDetailsText}>View details</Text>
        <Icon name="chevron-right" size={20} color={appTheme.colors.primary} />
      </View>
    </TouchableOpacity>
  );

  const renderOrderDetails = () => {
    const modalTopPadding =
      Math.max(
        insets.top,
        Platform.OS === 'android' ? StatusBar.currentHeight || 28 : 48,
      ) + 10;
    const modalBottomPadding = Math.max(insets.bottom, 20) + 12;
    const orderItems = Array.isArray(selectedOrder?.items) ? selectedOrder.items : [];
    return (
      <View style={styles.modalContainer}>
        <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
        <View style={[styles.modalHeader, {paddingTop: modalTopPadding}]}>
          <Text style={styles.modalTitle}>Order Details</Text>
          <TouchableOpacity
            onPress={() => setModalVisible(false)}
            style={styles.modalCloseBtn}
            activeOpacity={0.7}
            hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}>
            <Icon name="close" size={20} color={appTheme.colors.dark} />
          </TouchableOpacity>
        </View>

        <View style={styles.modalScrollWrapper}>
          <ScrollView
            style={styles.modalScrollView}
            contentContainerStyle={[
              styles.modalScrollContent,
              {paddingBottom: 24},
            ]}
            showsVerticalScrollIndicator={true}
            bounces={true}
            alwaysBounceVertical={true}
            scrollEnabled={true}
            contentInsetAdjustmentBehavior="never">
        {/* Order Summary */}
        <View style={styles.detailSection}>
          <Text style={styles.sectionTitle}>Order Summary</Text>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Order ID:</Text>
            <Text style={styles.detailValue}>#{selectedOrder.id.slice(-6).toUpperCase()}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Date:</Text>
            <Text style={styles.detailValue}>{formatDate(selectedOrder.createdAt)} at {formatTime(selectedOrder.createdAt)}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Status:</Text>
            <View style={[styles.statusBadge, {backgroundColor: getStatusColor(selectedOrder.orderStatus)}]}>
              <Text style={styles.statusBadgeText}>
                {selectedOrder.orderStatus.charAt(0).toUpperCase() + selectedOrder.orderStatus.slice(1)}
              </Text>
            </View>
          </View>
          {selectedOrder.updatedAt && (
            <View style={[styles.detailRow, styles.detailRowLast]}>
              <Text style={styles.detailLabel}>Last Updated:</Text>
              <Text style={styles.detailValue}>{formatDate(selectedOrder.updatedAt)} at {formatTime(selectedOrder.updatedAt)}</Text>
            </View>
          )}
        </View>

        {/* Items List */}
        <View style={styles.detailSection}>
          <Text style={styles.sectionTitle}>Items ({orderItems.length})</Text>
          {orderItems.map((item, index) => (
            <View key={index} style={styles.itemRow}>
              <View style={styles.itemInfo}>
                <Text style={styles.itemName}>{item.title}</Text>
                {item.brand && <Text style={styles.itemBrand}>{item.brand}</Text>}
              </View>
              <View style={styles.itemQuantity}>
                <Text style={styles.itemQtyText}>{item.quantity} × {item.units}</Text>
              </View>
            </View>
          ))}
        </View>

        {/* Delivery Info */}
        {selectedOrder.deliveryAddress && (
          <View style={styles.detailSection}>
            <Text style={styles.sectionTitle}>Delivery Information</Text>
            <View style={styles.addressContainer}>
              <Icon name="map-marker-outline" size={20} color={appTheme.colors.primary} />
              <Text style={styles.addressText}>{selectedOrder.deliveryAddress}</Text>
            </View>
          </View>
        )}

        {/* Notes */}
        {selectedOrder.notes && (
          <View style={styles.detailSection}>
            <Text style={styles.sectionTitle}>Special Instructions</Text>
            <Text style={styles.notesText}>{selectedOrder.notes}</Text>
          </View>
        )}
          </ScrollView>
        </View>

        <View
          style={[
            styles.modalFooter,
            {paddingBottom: modalBottomPadding},
          ]}>
          <View style={styles.modalFooterButtons}>
            <TouchableOpacity
              style={styles.downloadButton}
              activeOpacity={0.85}
              onPress={() => generatePDF(selectedOrder)}>
              <Icon name="file-pdf-box" size={18} color="#FFFFFF" />
              <Text style={styles.downloadButtonText}>Download PDF</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.downloadButton}
              activeOpacity={0.85}
              onPress={() => generateExcel(selectedOrder)}>
              <Icon name="file-excel-box" size={18} color="#FFFFFF" />
              <Text style={styles.downloadButtonText}>Download Excel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={appTheme.colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      <View style={[styles.header, {paddingTop: headerTopPadding}]}>
        <Text style={styles.headerTitle}>My Orders</Text>
        <View style={styles.sortContainer}>
          <TouchableOpacity
            style={[styles.sortButton, sortBy === 'newest' && styles.activeSortButton]}
            onPress={() => setSortBy('newest')}
            activeOpacity={0.8}
          >
            <Text style={[styles.sortButtonText, sortBy === 'newest' && styles.activeSortButtonText]}>
              Newest
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.sortButton, sortBy === 'oldest' && styles.activeSortButton]}
            onPress={() => setSortBy('oldest')}
            activeOpacity={0.8}
          >
            <Text style={[styles.sortButtonText, sortBy === 'oldest' && styles.activeSortButtonText]}>
              Oldest
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.filterBarWrapper}>
        {renderStatusFilter()}
      </View>

      {orders.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyTitle}>No orders yet</Text>
          <Text style={styles.emptySubtitle}>Your orders will appear here</Text>
          <TouchableOpacity
            style={styles.retryOrdersBtn}
            onPress={onRefreshOrders}
            activeOpacity={0.85}>
            <Text style={styles.retryOrdersBtnText}>Refresh</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={getSortedOrders()}
          renderItem={renderOrderItem}
          keyExtractor={item => item.id}
          style={styles.flatList}
          contentContainerStyle={[styles.listContent, {paddingBottom: listBottomPadding}]}
          showsVerticalScrollIndicator={true}
          scrollEnabled={true}
          removeClippedSubviews={false}
          initialNumToRender={12}
          contentInsetAdjustmentBehavior="never"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefreshOrders}
              colors={[appTheme.colors.primary]}
              tintColor={appTheme.colors.primary}
            />
          }
        />
      )}

      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setModalVisible(false)}
      >
        <GestureHandlerRootView style={{flex: 1}}>
          {selectedOrder && renderOrderDetails()}
          <CustomDialog
            visible={dialog.visible && modalVisible}
            type={dialog.type}
            icon={dialog.icon}
            title={dialog.title}
            message={dialog.message}
            buttons={dialog.buttons}
            onClose={closeDialog}
          />
        </GestureHandlerRootView>
      </Modal>
      <CustomDialog
        visible={dialog.visible && !modalVisible}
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
    backgroundColor: '#F7F8F5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F7F8F5',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: appTheme.colors.white,
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.05)',
  },
  flatList: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: appTheme.colors.primary,
  },
  sortContainer: {
    flexDirection: 'row',
    backgroundColor: '#F1F3F0',
    borderRadius: 20,
    padding: 3,
  },
  sortButton: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 17,
  },
  activeSortButton: {
    backgroundColor: appTheme.colors.primary,
  },
  sortButtonText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#6B7280',
  },
  activeSortButtonText: {
    color: appTheme.colors.white,
  },
  filterBarWrapper: {
    backgroundColor: appTheme.colors.white,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.04)',
  },
  statusFilterContainer: {
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  statusFilterButton: {
    paddingHorizontal: 16,
    height: 36,
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 1.2,
    marginRight: 10,
    backgroundColor: appTheme.colors.white,
  },
  activeStatusFilter: {
    backgroundColor: appTheme.colors.primary,
    borderColor: appTheme.colors.primary,
  },
  statusFilterText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#374151',
  },
  activeStatusFilterText: {
    color: appTheme.colors.white,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 105,
  },
  orderCard: {
    backgroundColor: appTheme.colors.white,
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.05)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  orderId: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1F2937',
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 14,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: appTheme.colors.white,
  },
  orderMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metaText: {
    fontSize: 13,
    color: '#6B7280',
    marginLeft: 5,
  },
  orderFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  viewDetailsText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: appTheme.colors.primary,
    marginRight: 3,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: appTheme.colors.dark,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#666666',
    textAlign: 'center',
  },
  retryOrdersBtn: {
    marginTop: 16,
    backgroundColor: appTheme.colors.primary,
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 20,
  },
  retryOrdersBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: appTheme.colors.white,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 14,
    paddingHorizontal: 20,
    backgroundColor: appTheme.colors.white,
    borderBottomWidth: 1,
    borderBottomColor: '#ECEFE9',
    zIndex: 2,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: appTheme.colors.dark,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3F4F1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScrollWrapper: {
    flex: 1,
    minHeight: 0,
  },
  modalScrollView: {
    flex: 1,
  },
  modalScrollContent: {
    paddingHorizontal: 20,
    paddingTop: 18,
  },
  detailSection: {
    marginBottom: 22,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: appTheme.colors.dark,
    marginBottom: 10,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#EFF1EC',
  },
  detailRowLast: {
    borderBottomWidth: 0,
  },
  detailLabel: {
    fontSize: 14.5,
    color: '#737B6E',
  },
  detailValue: {
    fontSize: 14.5,
    color: appTheme.colors.dark,
    fontWeight: '600',
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#EFF1EC',
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '600',
    color: appTheme.colors.dark,
    marginBottom: 3,
  },
  itemBrand: {
    fontSize: 12.5,
    color: '#737B6E',
  },
  itemQuantity: {
    marginLeft: 10,
    backgroundColor: '#F3F6F0',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  itemQtyText: {
    fontSize: 13.5,
    color: appTheme.colors.dark,
    fontWeight: '700',
  },
  addressContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 6,
    backgroundColor: '#F6F7F4',
    padding: 12,
    borderRadius: 12,
  },
  addressText: {
    fontSize: 14.5,
    color: appTheme.colors.dark,
    marginLeft: 10,
    flex: 1,
    lineHeight: 20,
  },
  notesText: {
    fontSize: 14.5,
    color: appTheme.colors.dark,
    lineHeight: 21,
    backgroundColor: '#F6F7F4',
    padding: 12,
    borderRadius: 12,
  },
  modalFooter: {
    backgroundColor: appTheme.colors.white,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#ECEFE9',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
  },
  modalFooterButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  downloadButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: appTheme.colors.primary,
    height: 46,
    borderRadius: 23,
  },
  downloadButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
});

export default OrderHistoryScreen;
