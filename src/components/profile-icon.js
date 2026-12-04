import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const ProfileIcon = () => {
  const navigation = useNavigation();
  const [userInitials, setUserInitials] = useState('');

  const loadUserData = async () => {
    try {
      const userData = await AsyncStorage.getItem('user');
      const user = JSON.parse(userData);

      if (user && user.name) {
        const initials = user.name
          .split(' ')
          .filter(Boolean)
          .map(part => part[0])
          .join('')
          .substring(0, 2);
        setUserInitials(initials.toUpperCase());
      } else {
        setUserInitials('UN');
      }
    } catch (error) {
      console.error('Failed to load user data:', error);
    }
  };

  useEffect(() => {
    loadUserData();
  }, []);

  return (
    <TouchableOpacity
      onPress={() => navigation.navigate('ProfileScreen')}
      style={styles.profileContainer}
      activeOpacity={0.8}
    >
      <View style={styles.profileCircle}>
        <Text style={styles.profileText}>{userInitials}</Text>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  profileContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(0, 0, 0, 0.22)',
    borderWidth: 1.5,
    borderColor: '#E8C56B',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileText: {
    color: '#F8E39A',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
});

export default ProfileIcon;
