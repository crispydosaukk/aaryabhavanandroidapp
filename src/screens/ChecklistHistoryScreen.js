import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { FlatList } from 'react-native-gesture-handler';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GradientBox from '../components/GradientBox';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import appTheme from '../abTheme';
import firestore from '@react-native-firebase/firestore';
import { useSelector } from 'react-redux';
import moment from 'moment';

const getTimestampMs = (timestamp) => {
  if (!timestamp) return 0;
  if (typeof timestamp.toDate === 'function') {
    return timestamp.toDate().getTime();
  }
  if (typeof timestamp._seconds === 'number') {
    return timestamp._seconds * 1000;
  }
  if (typeof timestamp.seconds === 'number') {
    return timestamp.seconds * 1000;
  }
  const parsed = new Date(timestamp).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
};

const ChecklistHistoryScreen = () => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const headerTopPadding =
    Math.max(
      insets.top,
      Platform.OS === 'android' ? StatusBar.currentHeight || 28 : 20,
    ) + 10;
  const listBottomPadding = Math.max(insets.bottom, 16) + 20;
  const { user } = useSelector(state => state.user);
  
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const sortReportsDesc = useCallback((docsList) =>
    docsList.sort((a, b) => {
      const msA = getTimestampMs(a.updatedAt || a.submittedAt || a.createdAt);
      const msB = getTimestampMs(b.updatedAt || b.submittedAt || b.createdAt);
      return msB - msA;
    }),
  []);

  const buildCandidateQueries = useCallback(() => {
    const rawEmail = (user?.email || '').trim();
    const lowerEmail = rawEmail.toLowerCase();
    const capitalizedEmail = lowerEmail
      ? lowerEmail.charAt(0).toUpperCase() + lowerEmail.slice(1)
      : '';
    const emailVariants = Array.from(
      new Set([rawEmail, lowerEmail, capitalizedEmail].filter(Boolean)),
    );
    const nameCandidates = Array.from(
      new Set([user?.name, user?.restaurantName].filter(Boolean)),
    );
    const baseRef = firestore().collection('checklist_reports');
    const queries = [];

    if (emailVariants.length > 0) {
      for (const field of ['submittedByEmail', 'email', 'userEmail']) {
        queries.push(
          (emailVariants.length > 1
            ? baseRef.where(field, 'in', emailVariants)
            : baseRef.where(field, '==', emailVariants[0])
          ).limit(15),
        );
      }
    }

    if (user?.id) {
      queries.push(baseRef.where('userId', '==', user.id).limit(15));
    }

    if (nameCandidates.length > 0) {
      queries.push(
        (nameCandidates.length > 1
          ? baseRef.where('submittedByName', 'in', nameCandidates)
          : baseRef.where('submittedByName', '==', nameCandidates[0])
        ).limit(15),
      );
    }

    return { emailVariants, queries };
  }, [user?.email, user?.id, user?.name, user?.restaurantName]);

  const mergeSnapshots = useCallback(
    snapshots => {
      const byId = new Map();
      snapshots.forEach(snap => {
        if (snap && !snap.empty) {
          snap.docs.forEach(doc => {
            if (!byId.has(doc.id)) {
              byId.set(doc.id, { id: doc.id, ...doc.data() });
            }
          });
        }
      });
      return sortReportsDesc(Array.from(byId.values()));
    },
    [sortReportsDesc],
  );

  const fetchMatchedReports = useCallback(
    async ({ source } = {}) => {
      const { queries } = buildCandidateQueries();
      if (queries.length === 0) return [];
      const snapshots = await Promise.all(
        queries.map(q => (source ? q.get({ source }).catch(() => null) : q.get().catch(() => null))),
      );
      return mergeSnapshots(snapshots);
    },
    [buildCandidateQueries, mergeSnapshots],
  );

  useEffect(() => {
    let isCancelled = false;
    const { emailVariants, queries } = buildCandidateQueries();

    if (queries.length === 0) {
      setLoading(false);
      return undefined;
    }

    // Warm UI immediately from Firestore local cache if available
    fetchMatchedReports({ source: 'cache' })
      .then(cachedList => {
        if (!isCancelled && cachedList.length > 0) {
          setReports(cachedList);
          setLoading(false);
        }
      })
      .catch(() => {});

    // Run full parallel query once so email/userId/name variants all populate in 1 RTT
    fetchMatchedReports()
      .then(list => {
        if (!isCancelled) {
          setReports(list);
          setLoading(false);
        }
      })
      .catch(err => {
        console.error('Checklist history load error:', err);
        if (!isCancelled) setLoading(false);
      });

    if (emailVariants.length === 0) {
      return () => {
        isCancelled = true;
      };
    }

    const baseRef = firestore().collection('checklist_reports');
    const primaryQuery = (
      emailVariants.length > 1
        ? baseRef.where('submittedByEmail', 'in', emailVariants)
        : baseRef.where('submittedByEmail', '==', emailVariants[0])
    ).limit(15);

    const unsubscribe = primaryQuery.onSnapshot(
      snapshot => {
        if (isCancelled || !snapshot || snapshot.empty) return;
        const fetchedReports = sortReportsDesc(
          snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })),
        );
        setReports(prev => {
          const byId = new Map(prev.map(item => [item.id, item]));
          fetchedReports.forEach(item => byId.set(item.id, item));
          return sortReportsDesc(Array.from(byId.values()));
        });
        setLoading(false);
      },
      error => {
        console.warn('Checklist snapshot listener warning:', error?.message);
      },
    );

    return () => {
      isCancelled = true;
      unsubscribe();
    };
  }, [buildCandidateQueries, fetchMatchedReports, sortReportsDesc]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const list = await fetchMatchedReports();
      setReports(list);
    } catch (error) {
      console.error('Failed to refresh checklist history', error);
    } finally {
      setRefreshing(false);
    }
  }, [fetchMatchedReports]);

  const Header = () => (
    <GradientBox
      colors={[appTheme.colors.primary, appTheme.colors.secondary]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={[styles.header, { paddingTop: headerTopPadding }]}
    >
      <TouchableOpacity
        onPress={() => navigation.goBack()}
        style={styles.backButton}
        activeOpacity={0.8}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <MaterialIcons name="arrow-back" size={24} color="white" />
      </TouchableOpacity>
      <Text style={styles.headerTitle}>Checklist History</Text>
      <View style={{ width: 32 }} />
    </GradientBox>
  );

  const renderReportCard = ({ item }) => {
    const timestamp = item.updatedAt || item.submittedAt || item.createdAt;
    const ms = getTimestampMs(timestamp);
    const dateStr = ms > 0 ? moment(ms).format('MMM DD, YYYY - hh:mm A') : 'Unknown Date';

    return (
      <View style={styles.reportCard}>
        <View style={styles.reportInfo}>
          <Text style={styles.reportTitle}>{item.checklistTitle || 'Untitled Checklist'}</Text>
          <View style={styles.dateRow}>
            <MaterialIcons name="event-available" size={14} color={appTheme.colors.dark + '80'} />
            <Text style={styles.reportDate}>{dateStr}</Text>
          </View>
        </View>
        
        <TouchableOpacity 
          style={styles.editButton}
          onPress={() => navigation.navigate('ChecklistFormScreen', { 
            checklistId: item.checklistId, 
            title: item.checklistTitle, 
            reportId: item.id 
          })}
        >
          <MaterialIcons name="edit" size={20} color={appTheme.colors.primary} />
          <Text style={styles.editButtonText}>Edit</Text>
        </TouchableOpacity>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
        <Header />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={appTheme.colors.primary} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <Header />
      {reports.length === 0 ? (
        <View style={styles.emptyContainer}>
          <MaterialIcons name="history" size={64} color={appTheme.colors.dark + '30'} />
          <Text style={styles.emptyText}>No submitted checklists found.</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={onRefresh}
            activeOpacity={0.85}
          >
            <Text style={styles.retryButtonText}>Refresh</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={reports}
          keyExtractor={item => item.id}
          renderItem={renderReportCard}
          style={styles.flatList}
          contentContainerStyle={[styles.listContainer, { paddingBottom: listBottomPadding }]}
          showsVerticalScrollIndicator={true}
          bounces={true}
          alwaysBounceVertical={true}
          scrollEnabled={true}
          contentInsetAdjustmentBehavior="never"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[appTheme.colors.primary]}
              tintColor={appTheme.colors.primary}
            />
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F6F1',
  },
  centerContainer: {
    flex: 1,
    backgroundColor: '#F5F6F1',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 16,
    zIndex: 2,
  },
  flatList: {
    flex: 1,
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
    flex: 1,
    textAlign: 'center',
  },
  listContainer: {
    padding: 16,
  },
  reportCard: {
    backgroundColor: 'white',
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#E4EAD9',
  },
  reportInfo: {
    flex: 1,
    marginRight: 12,
  },
  reportTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: appTheme.colors.dark,
    marginBottom: 6,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  reportDate: {
    fontSize: 13,
    color: appTheme.colors.dark + '80',
    marginLeft: 4,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: appTheme.colors.pastelPeach,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  editButtonText: {
    color: appTheme.colors.primary,
    fontWeight: '600',
    fontSize: 14,
    marginLeft: 4,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    marginTop: 16,
    fontSize: 16,
    color: appTheme.colors.dark + '80',
  },
  retryButton: {
    marginTop: 16,
    backgroundColor: appTheme.colors.primary,
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 20,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
});

export default ChecklistHistoryScreen;
