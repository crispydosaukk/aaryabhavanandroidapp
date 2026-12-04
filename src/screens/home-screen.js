import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  Dimensions,
  RefreshControl,
  TextInput,
  Platform,
  StatusBar,
} from 'react-native';
import { db } from '../firebase-config';
import {
  collection,
  doc,
  getDoc,
  getDocs,
} from '@react-native-firebase/firestore';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useNavigation } from '@react-navigation/native';
import { useDispatch, useSelector } from 'react-redux';
import { setCartData } from '../features/cart-slice';
import LinearGradient from 'react-native-linear-gradient';
import CartIcon from '../components/cart-icon';
import ProfileIcon from '../components/profile-icon';
import appTheme from '../abTheme';
import logo from '../assets/abLogoIcon.png';

const { width } = Dimensions.get('window');
const CARD_WIDTH = (width - 44) / 2;

const HomeScreen = () => {
  const navigation = useNavigation();
  const dispatch = useDispatch();
  const [categories, setCategories] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filteredCategories, setFilteredCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const { user } = useSelector(state => state.user);

  const loadCartData = async () => {
    try {
      if (!user?.id) {
        return;
      }
      const userCartRef = doc(db, 'userCart', user.id);
      const cartDoc = await getDoc(userCartRef);
      if (cartDoc.exists) {
        dispatch(setCartData(cartDoc.data()));
      }
    } catch (error) {
      console.error('Failed to load cart data:', error);
    }
  };

  const fetchCategories = async () => {
    try {
      setLoading(true);
      const catRef = collection(db, 'inventoryCategory');
      const querySnapshot = await getDocs(catRef);
      if (!querySnapshot.empty) {
        const categoriesArray = querySnapshot.docs.map(docSnap => ({
          id: docSnap.id,
          ...docSnap.data(),
        }));
        setCategories(categoriesArray);
        setFilteredCategories(categoriesArray);
      }
    } catch (error) {
      console.error('Error fetching categories:', error);
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadCartData(), fetchCategories()]);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    loadCartData();
    fetchCategories();
  }, []);

  useEffect(() => {
    if (searchQuery.trim() === '') {
      setFilteredCategories(categories);
    } else {
      const filtered = categories.filter(category =>
        category.category.toLowerCase().includes(searchQuery.toLowerCase()),
      );
      setFilteredCategories(filtered);
    }
  }, [searchQuery, categories]);

  const renderHeader = () => (
    <LinearGradient
      colors={[appTheme.colors.primary, appTheme.colors.secondary]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.headerGradient}
    >
      <View style={styles.headerTop}>
        <ProfileIcon />
        <View style={styles.logoContainer}>
          <Image source={logo} style={styles.logo} resizeMode="contain" />
        </View>
        <CartIcon />
      </View>

      {user?.name ? (
        <Text style={styles.userName} numberOfLines={1}>
          {user.name}
        </Text>
      ) : null}

      <View style={styles.searchContainer}>
        <MaterialIcons
          name="search"
          size={20}
          color="rgba(255, 255, 255, 0.88)"
        />
        <TextInput
          style={styles.searchInput}
          placeholder="Search categories..."
          placeholderTextColor="rgba(255, 255, 255, 0.78)"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity
            onPress={() => setSearchQuery('')}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <MaterialIcons
              name="close"
              size={18}
              color="rgba(255, 255, 255, 0.85)"
            />
          </TouchableOpacity>
        )}
      </View>
    </LinearGradient>
  );

  const renderCategory = ({ item, index }) => {
    return (
      <TouchableOpacity
        style={[
          styles.categoryItem,
          index % 2 === 0 ? styles.cardLeft : styles.cardRight,
        ]}
        onPress={() =>
          navigation.navigate('CategoryItemsScreen', {
            categoryId: item.id,
            categoryName: item.category,
          })
        }
        activeOpacity={0.88}
      >
        <View style={styles.imageContainer}>
          <Image
            source={{ uri: item.image }}
            style={styles.categoryImage}
            resizeMode="cover"
          />
        </View>

        <View style={styles.categoryFooter}>
          <Text style={styles.categoryText} numberOfLines={2}>
            {item.category}
          </Text>
          <View style={styles.arrowCircle}>
            <MaterialIcons
              name="chevron-right"
              size={18}
              color={appTheme.colors.primary}
            />
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor="transparent"
        translucent
      />
      {renderHeader()}

      <FlatList
        data={filteredCategories}
        renderItem={renderCategory}
        keyExtractor={item => item.id}
        numColumns={2}
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[appTheme.colors.primary]}
            tintColor={appTheme.colors.primary}
          />
        }
        ListHeaderComponent={
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Shop by Category</Text>
            {filteredCategories.length > 0 ? (
              <Text style={styles.sectionCount}>
                {filteredCategories.length} categories
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <MaterialIcons
              name="search-off"
              size={48}
              color={appTheme.colors.dark + '50'}
            />
            <Text style={styles.emptyText}>
              {loading ? 'Loading categories...' : 'No categories found'}
            </Text>
            {!loading && (
              <TouchableOpacity
                style={styles.refreshButton}
                onPress={onRefresh}
              >
                <Text style={styles.refreshText}>Refresh</Text>
              </TouchableOpacity>
            )}
          </View>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F8F5',
  },
  headerGradient: {
    paddingTop:
      Platform.OS === 'android' ? (StatusBar.currentHeight || 28) + 12 : 16,
    paddingBottom: 18,
    paddingHorizontal: 16,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  logoContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 82,
    height: 50,
  },
  userName: {
    fontSize: 20,
    fontWeight: '700',
    color: appTheme.colors.white,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 14,
    letterSpacing: 0.3,
    textShadowColor: 'rgba(0, 0, 0, 0.15)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 24,
    paddingHorizontal: 16,
    height: 46,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.32)',
  },
  searchInput: {
    flex: 1,
    marginLeft: 10,
    fontSize: 15,
    color: appTheme.colors.white,
    paddingVertical: 0,
    height: '100%',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 12,
  },
  sectionTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: appTheme.colors.dark,
    letterSpacing: 0.2,
  },
  sectionCount: {
    fontSize: 13,
    fontWeight: '600',
    color: appTheme.colors.secondary,
  },
  listContainer: {
    paddingBottom: 105,
  },
  categoryItem: {
    width: CARD_WIDTH,
    backgroundColor: appTheme.colors.white,
    borderRadius: 16,
    marginBottom: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.05)',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  cardLeft: {
    marginLeft: 16,
    marginRight: 6,
  },
  cardRight: {
    marginLeft: 6,
    marginRight: 16,
  },
  imageContainer: {
    width: '100%',
    height: CARD_WIDTH * 0.84,
    backgroundColor: '#F3F4F6',
    position: 'relative',
  },
  categoryImage: {
    width: '100%',
    height: '100%',
  },
  arrowCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#EEF5EA',
    borderWidth: 1,
    borderColor: 'rgba(54, 103, 50, 0.14)',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  categoryFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 11,
    minHeight: 54,
    backgroundColor: appTheme.colors.white,
  },
  categoryText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#1F2937',
    lineHeight: 19,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 80,
    paddingHorizontal: appTheme.spacing.lg,
  },
  emptyText: {
    marginTop: appTheme.spacing.md,
    fontSize: 16,
    color: appTheme.colors.dark + '80',
    textAlign: 'center',
  },
  refreshButton: {
    marginTop: appTheme.spacing.md,
    paddingVertical: appTheme.spacing.sm,
    paddingHorizontal: appTheme.spacing.lg,
    backgroundColor: appTheme.colors.primary,
    borderRadius: appTheme.borderRadius.lg,
  },
  refreshText: {
    color: appTheme.colors.white,
    fontWeight: '600',
  },
});

export default HomeScreen;
