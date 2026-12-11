import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Platform,
  StatusBar,
  Image,
} from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setCartData } from '../features/cart-slice';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import GradientBox from '../components/GradientBox';
import appTheme from '../abTheme';
import CustomDialog from '../components/CustomDialog';

const ProfileScreen = () => {
  const { user } = useSelector(state => state.user);
  const dispatch = useDispatch();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const headerTopPadding =
    Math.max(
      insets.top,
      Platform.OS === 'android' ? StatusBar.currentHeight || 28 : 20,
    ) + 10;
  const scrollBottomPadding = Math.max(insets.bottom, 16) + 28;
  const [dialog, setDialog] = useState({ visible: false });

  const closeDialog = () => setDialog(prev => ({ ...prev, visible: false }));
  const showDialog = (cfg) => setDialog({ visible: true, ...cfg });

  // Animation values
  const scaleValue = useRef(new Animated.Value(1)).current;
  const fadeAnim = useRef(new Animated.Value(1)).current;

  const confirmLogout = async () => {
    try {
      Animated.timing(fadeAnim, { toValue: 0, duration: 300, useNativeDriver: true }).start();
      dispatch({ type: 'CLEAR_USER' });
      dispatch(setCartData({}));
      await AsyncStorage.removeItem('user');
      navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
    } catch (error) {
      console.error('Error during logout:', error);
      showDialog({
        type: 'error',
        title: 'Logout Failed',
        message: 'Failed to log out. Please try again.',
      });
    }
  };

  const handleLogout = () => {
    Animated.sequence([
      Animated.timing(scaleValue, { toValue: 0.95, duration: 100, useNativeDriver: true }),
      Animated.timing(scaleValue, { toValue: 1, duration: 100, useNativeDriver: true }),
    ]).start();

    showDialog({
      type: 'logout',
      icon: 'logout',
      title: 'Log Out',
      message: 'Are you sure you want to log out of your account?',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Log Out', style: 'destructive', onPress: confirmLogout },
      ],
    });
  };

  const renderRestaurantTitle = () => {
    const raw = (user?.restaurantName || 'Aarya Bhavan').trim();
    const parts = raw.split(/\s+/);
    if (parts.length > 1) {
      const last = parts.pop();
      return (
        <Text style={styles.brandTitle}>
          <Text style={styles.brandPrimary}>{parts.join(' ')} </Text>
          <Text style={styles.brandSecondary}>{last}</Text>
        </Text>
      );
    }
    return <Text style={[styles.brandTitle, styles.brandPrimary]}>{raw}</Text>;
  };

  const initials =
    user?.name
      ?.split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map(n => n[0])
      .join('')
      .toUpperCase() || 'U';

  const InfoRow = ({ icon, label, value, isLast }) => (
    <View style={[styles.infoRow, isLast && { borderBottomWidth: 0 }]}>
      <View style={styles.infoLeft}>
        <View style={styles.infoIconWrapper}>
          <Icon name={icon} size={18} color={appTheme.colors.primary} />
        </View>
        <Text style={styles.infoLabel}>{label}</Text>
      </View>
      <Text style={styles.infoValue} numberOfLines={2}>
        {value || 'Not provided'}
      </Text>
    </View>
  );

  const ActionRow = ({ icon, title, subtitle, onPress, gradientColors, isLast }) => (
    <TouchableOpacity style={[styles.actionCard, isLast && { borderBottomWidth: 0 }]} onPress={onPress} activeOpacity={0.7}>
      <GradientBox colors={gradientColors} style={styles.actionIconWrapper} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
        <MaterialIcons name={icon} size={22} color="white" />
      </GradientBox>
      <View style={styles.actionTextWrapper}>
        <Text style={styles.actionTitle}>{title}</Text>
        {subtitle && <Text style={styles.actionSubtitle}>{subtitle}</Text>}
      </View>
      <MaterialIcons name="chevron-right" size={22} color="#8D9687" />
    </TouchableOpacity>
  );

  return (
    <GradientBox
      colors={['#FDFCF3', '#FAF4D8']}
      style={{ flex: 1 }}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
    >
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      <Animated.View style={[styles.container, { opacity: fadeAnim }]}>
        <ScrollView
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={true}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottomPadding }]}
          bounces={true}
          alwaysBounceVertical={true}
          scrollEnabled={true}
          contentInsetAdjustmentBehavior="never"
        >
          {/* Top Navigation with Seamless Centered Logo */}
          <View style={[styles.topHeader, { paddingTop: headerTopPadding }]}>
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.backButton}
              activeOpacity={0.75}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <MaterialIcons name="arrow-back" size={20} color={appTheme.colors.primary} />
            </TouchableOpacity>
            <Image
              source={require('../assets/abLogo.png')}
              style={styles.logo}
              resizeMode="contain"
            />
            <View style={{ width: 38 }} />
          </View>

          <View style={styles.mainContent}>
            {/* Profile Card */}
            <View style={styles.profileCard}>
              <GradientBox
                colors={[appTheme.colors.primary, appTheme.colors.secondary]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.avatarCircle}
              >
                <Text style={styles.avatarText}>{initials}</Text>
              </GradientBox>

              {renderRestaurantTitle()}
              {(() => {
                const restName = (user?.restaurantName || 'Aarya Bhavan').trim().toLowerCase();
                const personName = (user?.name || '').trim();
                const hasDistinctName = Boolean(personName && personName.toLowerCase() !== restName);
                return hasDistinctName ? (
                  <Text style={styles.subPersonText}>{personName}</Text>
                ) : null;
              })()}
              <Text style={styles.emailText}>{user?.email || 'No email available'}</Text>

              <View style={styles.cardDivider} />

              <InfoRow icon="phone-outline" label="Phone" value={user?.phone} />
              <InfoRow icon="map-marker-outline" label="Location" value={user?.address} />
              <View style={[styles.infoRow, { borderBottomWidth: 0 }]}>
                <View style={styles.infoLeft}>
                  <View style={styles.infoIconWrapper}>
                    <Icon name="shield-check-outline" size={18} color={appTheme.colors.primary} />
                  </View>
                  <Text style={styles.infoLabel}>Account status</Text>
                </View>
                <View style={styles.activeBadge}>
                  <View style={styles.activeDot} />
                  <Text style={styles.activeBadgeText}>Active</Text>
                </View>
              </View>

              <Animated.View style={{ transform: [{ scale: scaleValue }], width: '100%', marginTop: 16 }}>
                <TouchableOpacity onPress={handleLogout} activeOpacity={0.85} style={styles.logoutWrapper}>
                  <GradientBox
                    colors={[appTheme.colors.primary, appTheme.colors.secondary]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.logoutButton}
                  >
                    <Icon name="logout" size={19} color="#FFFFFF" />
                    <Text style={styles.logoutButtonText}>LOG OUT</Text>
                  </GradientBox>
                </TouchableOpacity>
              </Animated.View>
            </View>

            {/* Operations Card */}
            <Text style={styles.sectionTitle}>Operations</Text>
            <View style={styles.actionsContainer}>
              <ActionRow
                icon="restaurant"
                title="Kitchen Checklists"
                subtitle="Daily kitchen workflows"
                gradientColors={['#366732', '#5A924E']}
                onPress={() => navigation.navigate('ChecklistSelectionScreen', { type: 'kitchen' })}
              />
              <ActionRow
                icon="storefront"
                title="Restaurant Checklists"
                subtitle="Front-of-house operations"
                gradientColors={['#F68422', '#E06910']}
                onPress={() => navigation.navigate('ChecklistSelectionScreen', { type: 'restaurant' })}
              />
              <ActionRow
                icon="history"
                title="Checklist History"
                subtitle="View and edit past reports"
                gradientColors={['#2E7D32', '#F68422']}
                onPress={() => navigation.navigate('ChecklistHistoryScreen')}
                isLast
              />
            </View>
          </View>
        </ScrollView>
      </Animated.View>
      <CustomDialog
        visible={dialog.visible}
        type={dialog.type}
        icon={dialog.icon}
        title={dialog.title}
        message={dialog.message}
        buttons={dialog.buttons}
        onClose={closeDialog}
      />
    </GradientBox>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 36,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 14,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E8E3CE',
  },
  logo: {
    width: 72,
    height: 52,
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 0.3,
    textAlign: 'center',
    marginBottom: 4,
  },
  brandPrimary: {
    color: appTheme.colors.primary,
  },
  brandSecondary: {
    color: appTheme.colors.secondary,
  },
  mainContent: {
    paddingHorizontal: 18,
  },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 18,
    marginBottom: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#EAE4CE',
  },
  avatarCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  subPersonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#2A3427',
    marginBottom: 2,
    textAlign: 'center',
  },
  emailText: {
    fontSize: 13.5,
    color: '#6D7768',
    textAlign: 'center',
  },
  cardDivider: {
    width: '100%',
    height: 1,
    backgroundColor: '#F0ECE0',
    marginTop: 16,
    marginBottom: 6,
  },
  infoRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F1E8',
  },
  infoLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 12,
  },
  infoIconWrapper: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F3F7EE',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  infoLabel: {
    fontSize: 13.5,
    color: '#6D7768',
    fontWeight: '500',
  },
  infoValue: {
    fontSize: 13.5,
    color: '#1D261B',
    fontWeight: '700',
    flex: 1,
    textAlign: 'right',
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EAF4E6',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    gap: 5,
  },
  activeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: appTheme.colors.primary,
  },
  activeBadgeText: {
    color: appTheme.colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  logoutWrapper: {
    borderRadius: 24,
    overflow: 'hidden',
  },
  logoutButton: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
  },
  logoutButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 15,
    letterSpacing: 0.8,
    marginLeft: 8,
  },
  sectionTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#6E7769',
    textTransform: 'uppercase',
    letterSpacing: 1.1,
    marginBottom: 10,
    marginLeft: 6,
  },
  actionsContainer: {
    backgroundColor: 'white',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#EAE4CE',
  },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F1E8',
  },
  actionIconWrapper: {
    width: 42,
    height: 42,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  actionTextWrapper: {
    flex: 1,
  },
  actionTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#1D261B',
    marginBottom: 2,
  },
  actionSubtitle: {
    fontSize: 12.5,
    color: '#6D7768',
    fontWeight: '400',
  },
});

export default ProfileScreen;
