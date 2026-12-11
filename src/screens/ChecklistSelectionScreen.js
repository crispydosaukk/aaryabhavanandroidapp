import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  StatusBar,
} from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GradientBox from '../components/GradientBox';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import appTheme from '../abTheme';

const ChecklistSelectionScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const headerTopPadding =
    Math.max(
      insets.top,
      Platform.OS === 'android' ? StatusBar.currentHeight || 28 : 20,
    ) + 10;
  const scrollBottomPadding = Math.max(insets.bottom, 16) + 24;
  const { type } = route.params || { type: 'kitchen' }; // 'kitchen' or 'restaurant'

  const kitchenChecklists = [
    { id: 'kitchen-opening', title: 'Daily Kitchen Opening Checklist', icon: 'wb-sunny' },
    { id: 'kitchen-closing', title: 'Daily Kitchen Closing Checklist', icon: 'nights-stay' },
    { id: 'kitchen-cleaning', title: 'Daily Kitchen Cleaning Checklist', icon: 'cleaning-services' },
  ];

  const restaurantChecklists = [
    { id: 'restaurant-opening', title: 'Daily Restaurant Opening Checklist', icon: 'wb-sunny' },
    { id: 'restaurant-closing', title: 'Daily Restaurant Closing Checklist', icon: 'nights-stay' },
    { id: 'eho-compliance', title: 'Daily Kitchen EHO Compliance Checklist', icon: 'assignment-turned-in' },
  ];

  const checklists = type === 'kitchen' ? kitchenChecklists : restaurantChecklists;
  const title = type === 'kitchen' ? 'Kitchen Checklists' : 'Restaurant Checklists';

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
      <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
      <View style={{ width: 32 }} />
    </GradientBox>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <Header />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottomPadding }]}
        showsVerticalScrollIndicator={true}
        bounces={true}
        alwaysBounceVertical={true}
        scrollEnabled={true}
        contentInsetAdjustmentBehavior="never"
      >
        <Text style={styles.subtitle}>Select a checklist to proceed</Text>
        {checklists.map((item) => (
          <TouchableOpacity
            key={item.id}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('ChecklistFormScreen', { checklistId: item.id, title: item.title })}
          >
            <GradientBox
              colors={['#ffffff', '#fdfdfd']}
              style={styles.card}
            >
              <View style={styles.iconContainer}>
                <MaterialIcons name={item.icon} size={32} color={appTheme.colors.primary} />
              </View>
              <View style={styles.cardContent}>
                <Text style={styles.cardTitle}>{item.title}</Text>
              </View>
              <MaterialIcons name="chevron-right" size={24} color={appTheme.colors.dark + '80'} />
            </GradientBox>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F6F1',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 16,
    zIndex: 2,
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    flex: 1,
    color: 'white',
    fontSize: 20,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
  },
  subtitle: {
    fontSize: 16,
    color: appTheme.colors.dark,
    marginBottom: 20,
    fontWeight: '500',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 18,
    marginBottom: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4EAD9',
  },
  iconContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: appTheme.colors.pastelPeach,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  cardContent: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: appTheme.colors.dark,
  },
});

export default ChecklistSelectionScreen;
