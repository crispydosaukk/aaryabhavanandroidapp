import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  Platform,
  StatusBar,
  FlatList,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { Plus, Calendar, Weight, AlertCircle, PoundSterling } from 'lucide-react-native';
import WasteItemCard from '../components/wasteItemCard';
import AddWasteModal from '../components/addWasteModel';
import LoadingSpinner, { EmptyState } from '../components/supportingComponent';
import CustomDialog from '../components/CustomDialog';
import appTheme from '../abTheme';
import firestore from '@react-native-firebase/firestore';

const WasteManagementScreen = () => {
  const { user } = useSelector(state => state.user);
  const insets = useSafeAreaInsets();
  const headerTopPadding =
    Math.max(
      insets.top,
      Platform.OS === 'android' ? StatusBar.currentHeight || 28 : 20,
    ) + 10;
  const listBottomPadding = Math.max(insets.bottom, 16) + 96;
  const [wasteItems, setWasteItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [totalWasteToday, setTotalWasteToday] = useState(0);
  const [totalWasteValue, setTotalWasteValue] = useState(0);
  const [dialog, setDialog] = useState({ visible: false });

  const closeDialog = () => setDialog(prev => ({ ...prev, visible: false }));

  const getWasteTimestampMs = (createdAt) => {
    if (!createdAt) return 0;
    if (typeof createdAt === 'object') {
      if (typeof createdAt.toMillis === 'function') return createdAt.toMillis();
      if (typeof createdAt.toDate === 'function') return createdAt.toDate().getTime();
      if (typeof createdAt._seconds === 'number') return createdAt._seconds * 1000;
      if (typeof createdAt.seconds === 'number') return createdAt.seconds * 1000;
    }
    const parsed = new Date(createdAt).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const sortWasteItemsDesc = (docs) =>
    docs
      .map(doc => ({ id: doc.id, ...doc.data() }))
      .sort((a, b) => getWasteTimestampMs(b.createdAt) - getWasteTimestampMs(a.createdAt))
      .slice(0, 50);

  useEffect(() => {
    if (!user?.id) {
      setLoading(false);
      return;
    }

    let isCancelled = false;
    const baseQuery = firestore()
      .collection('wastage')
      .where('userId', '==', user.id);

    baseQuery
      .get({ source: 'cache' })
      .then(cachedSnap => {
        if (isCancelled || cachedSnap.empty) return;
        const items = sortWasteItemsDesc(cachedSnap.docs);
        setWasteItems(items);
        calculateTodayStats(items);
        setLoading(false);
      })
      .catch(() => {});

    const unsubscribe = baseQuery.onSnapshot(
      (snapshot) => {
        if (isCancelled) return;
        const items = sortWasteItemsDesc(snapshot.docs);
        setWasteItems(items);
        calculateTodayStats(items);
        setLoading(false);
        setRefreshing(false);
      },
      (error) => {
        if (isCancelled) return;
        console.error('Error fetching waste items:', error);
        setDialog({
          visible: true,
          type: 'error',
          title: 'Load Failed',
          message: 'Failed to load waste items. Please pull down to refresh.',
        });
        setLoading(false);
        setRefreshing(false);
      }
    );

    return () => {
      isCancelled = true;
      unsubscribe();
    };
  }, [user?.id]);

  const calculateTodayStats = (items) => {
    const today = new Date().toDateString();
    
    const todayItems = items.filter(item => {
      // Handle both Firestore timestamp and string dates
      let itemDate;
      if (item.createdAt && typeof item.createdAt === 'object') {
        // Firestore timestamp format
        if ('toDate' in item.createdAt) {
          itemDate = item.createdAt.toDate();
        } else if ('_seconds' in item.createdAt) {
          itemDate = new Date(item.createdAt._seconds * 1000);
        }
      } else if (typeof item.createdAt === 'string') {
        // String date format
        itemDate = new Date(item.createdAt);
      }
      
      // Fallback to current date if parsing fails
      if (!itemDate || isNaN(itemDate.getTime())) {
        console.warn('Invalid date format for item:', item.id);
        itemDate = new Date();
      }
      
      return itemDate.toDateString() === today;
    });
  
    // Correct reduce functions
    const totalQuantity = todayItems.reduce((sum, item) => {
      const quantity = parseFloat(item.wastedQuantity) || 0;
      return sum + 1;
    }, 0);
  
    const totalValue = todayItems.reduce((sum, item) => {
      const value = parseFloat(item.estimatedValue) || 0;
      return sum + value;
    }, 0);
    
    setTotalWasteToday(totalQuantity);
    setTotalWasteValue(totalValue);
  };

  const onRefresh = async () => {
    if (!user?.id) {
      setRefreshing(false);
      return;
    }
    setRefreshing(true);
    try {
      const snapshot = await firestore()
        .collection('wastage')
        .where('userId', '==', user.id)
        .get();
      const items = sortWasteItemsDesc(snapshot.docs);
      setWasteItems(items);
      calculateTodayStats(items);
    } catch (error) {
      console.error('Error refreshing waste items:', error);
    } finally {
      setRefreshing(false);
    }
  };

  const handleAddWaste = () => {
    setShowAddModal(true);
  };

  const renderWasteItem = ({ item }) => (
    <WasteItemCard item={item} />
  );

  const renderHeader = () => (
    <View style={styles.header}>
      <View style={styles.statsContainer}>
        <View style={styles.statCard}>
          <Weight size={20} color={appTheme.colors.accent} />
          <Text style={styles.statValue}>
            {typeof totalWasteToday === 'number' ? totalWasteToday.toFixed(1) : '0.0'}
          </Text>
          <Text style={styles.statLabel}>Items Wasted Today</Text>
        </View>
        <View style={styles.statCard}>
          <AlertCircle size={20} color={appTheme.colors.secondary} />
          <Text style={styles.statValue}>
            <PoundSterling size={14} color={'black'} />
            {typeof totalWasteValue === 'number' ? totalWasteValue.toFixed(2) : '0.00'}
          </Text>
          <Text style={styles.statLabel}>Value Lost Today</Text>
        </View>
      </View>
    </View>
  );

  if (loading) {
    return <LoadingSpinner />;
  }

  return (
    <View style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      <View style={styles.container}>
        <View style={[styles.topBar, { paddingTop: headerTopPadding }]}>
          <Text style={styles.title}>Waste Management</Text>
          <TouchableOpacity style={styles.addButton} onPress={handleAddWaste} activeOpacity={0.85}>
            <Plus size={18} color={appTheme.colors.white} />
            <Text style={styles.addButtonText}>Add Waste</Text>
          </TouchableOpacity>
        </View>

        <FlatList
          data={wasteItems}
          renderItem={renderWasteItem}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={renderHeader}
          ListEmptyComponent={
            <EmptyState
              icon="trash-2"
              title="No Waste Items"
              subtitle="Start tracking your food waste by adding items"
              actionText="Add First Item"
              onActionPress={handleAddWaste}
            />
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[appTheme.colors.primary]}
            />
          }
          contentContainerStyle={[
            styles.listContainer,
            { paddingBottom: listBottomPadding },
            wasteItems.length === 0 && styles.emptyListContainer,
          ]}
          style={styles.flatList}
          showsVerticalScrollIndicator={true}
          scrollEnabled={true}
          removeClippedSubviews={false}
          initialNumToRender={12}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="never"
        />

        <AddWasteModal
          visible={showAddModal}
          onClose={() => setShowAddModal(false)}
          userId={user?.id}
        />
        <CustomDialog
          visible={dialog.visible}
          type={dialog.type}
          title={dialog.title}
          message={dialog.message}
          onClose={closeDialog}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F6F7F2',
  },
  container: {
    flex: 1,
    backgroundColor: '#F6F7F2',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E8ECE2',
  },
  title: {
    fontSize: 21,
    fontWeight: '800',
    color: '#1D261B',
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: appTheme.colors.primary,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 20,
  },
  addButtonText: {
    color: appTheme.colors.white,
    fontWeight: '700',
    fontSize: 13.5,
    marginLeft: 5,
  },
  flatList: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
  },
  statsContainer: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingVertical: 15,
    paddingHorizontal: 12,
    borderRadius: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E4EAD9',
  },
  statValue: {
    fontSize: 21,
    fontWeight: '700',
    color: '#1F2937',
    marginTop: 6,
  },
  statLabel: {
    fontSize: 12,
    color: '#374151',
    textAlign: 'center',
    marginTop: 4,
    fontWeight: '500',
  },
  listContainer: {
    paddingBottom: 105,
  },
  emptyListContainer: {
    flexGrow: 1,
  },
});

export default WasteManagementScreen;
