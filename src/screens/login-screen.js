import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  Keyboard,
} from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDispatch } from 'react-redux';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { collection, query, where, getDocs } from '@react-native-firebase/firestore';
import LinearGradient from 'react-native-linear-gradient';
import GradientBox from '../components/GradientBox';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { login } from '../features/user-slice';
import { db } from '../firebase-config';
import logo from '../assets/abLogo.png';
import appTheme from '../abTheme';
import CustomDialog from '../components/CustomDialog';

const SCREEN_BG = '#FFFDF4';

const LoginScreen = ({ navigation, route }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loginLoading, setLoginLoading] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [focusedField, setFocusedField] = useState(null);
  const [keyboardPadding, setKeyboardPadding] = useState(0);
  const [dialog, setDialog] = useState({ visible: false });
  const dispatch = useDispatch();

  const closeDialog = () => setDialog(prev => ({ ...prev, visible: false }));
  const scrollRef = useRef(null);
  const initialHeightRef = useRef(0);
  const currentHeightRef = useRef(0);
  const cardYRef = useRef(0);
  const fieldYRefs = useRef({});
  const focusedFieldRef = useRef(null);

  const scrollToField = fieldKey => {
    if (!fieldKey || !scrollRef.current) {
      return;
    }
    const fieldY = fieldYRefs.current[fieldKey];
    if (typeof fieldY === 'number') {
      const targetY = Math.max(0, cardYRef.current + fieldY - 24);
      setTimeout(() => {
        scrollRef.current?.scrollTo({ y: targetY, animated: true });
      }, 80);
    }
  };

  useEffect(() => {
    if (Platform.OS !== 'android') {
      return undefined;
    }
    const showSub = Keyboard.addListener('keyboardDidShow', e => {
      const kbHeight = e?.endCoordinates?.height || 0;
      const shrank = initialHeightRef.current - currentHeightRef.current;
      const needed = shrank > 40 ? 0 : kbHeight;
      setKeyboardPadding(needed);
      if (focusedFieldRef.current) {
        scrollToField(focusedFieldRef.current);
      }
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardPadding(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    const checkLoginStatus = async () => {
      try {
        const userData = await AsyncStorage.getItem('user');
        if (userData) {
          dispatch(login(JSON.parse(userData)));
          navigation.navigate('MainTabNavigator');
        }
      } catch (error) {
        console.error('Error checking login status:', error);
      } finally {
        setLoading(false);
      }
    };
    checkLoginStatus();
  }, []);

  useEffect(() => {
    if (route?.params?.prefillEmail) {
      setEmail(route.params.prefillEmail);
      setEmailError('');
      setPassword('');
      setPasswordError('');
    }
  }, [route?.params?.prefillEmail]);

  const validateEmail = value => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!value) {
      setEmailError('Email is required');
      return false;
    }
    if (!emailRegex.test(value.trim())) {
      setEmailError('Please enter a valid email');
      return false;
    }
    setEmailError('');
    return true;
  };

  const handleLogin = async () => {
    const isEmailValid = validateEmail(email);
    if (!password) {
      setPasswordError('Password is required');
    } else {
      setPasswordError('');
    }
    if (!isEmailValid || !password) {
      return;
    }

    setLoginLoading(true);
    try {
      // Create a query against the 'users' collection
      console.log(db, 'ITS DDBBB');
      const q = query(
        collection(db, 'users'),
        where('email', '==', email.toLowerCase().trim()),
        where('password', '==', password),
      );

      // Execute the query
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        // Get the first document (assuming emails are unique)
        const userDoc = querySnapshot.docs[0];
        const userData = {
          id: userDoc.id, // Include document ID
          ...userDoc.data(), // Spread all document data
        };

        // Dispatch to Redux and store in AsyncStorage
        dispatch(login(userData));
        await AsyncStorage.setItem('user', JSON.stringify(userData));

        // Navigate to main app screen
        navigation.navigate('MainTabNavigator');
      } else {
        setDialog({
          visible: true,
          type: 'error',
          icon: 'lock-alert-outline',
          title: 'Invalid Credentials',
          message: 'Incorrect email or password. Please check and try again.',
        });
      }
    } catch (error) {
      console.error('Login error:', error);
      setDialog({
        visible: true,
        type: 'error',
        title: 'Login Failed',
        message: 'Could not sign in right now. Please try again.',
      });
    } finally {
      setLoginLoading(false);
    }
  };

  const renderLoginForm = () => (
    <GradientBox
      colors={['#FFFDF4', '#FDF7DC', '#FAF0C8']}
      start={{ x: 0.2, y: 0 }}
      end={{ x: 0.8, y: 1 }}
      style={styles.root}
    >
      <StatusBar barStyle="dark-content" backgroundColor={SCREEN_BG} />
      <SafeAreaView
        edges={['top', 'bottom']}
        style={styles.safeArea}
        onLayout={e => {
          const h = e.nativeEvent.layout.height;
          if (!initialHeightRef.current || h > initialHeightRef.current) {
            initialHeightRef.current = h;
          }
          currentHeightRef.current = h;
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.flex, { paddingBottom: keyboardPadding }]}
        >
          <ScrollView
            ref={scrollRef}
            style={styles.flex}
            contentContainerStyle={styles.scrollContainer}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            bounces={true}
            contentInsetAdjustmentBehavior="never"
          >
            <View style={styles.logoContainer}>
              <Image source={logo} style={styles.logo} />
            </View>

            <View
              style={styles.formContainer}
              onLayout={e => {
                cardYRef.current = e.nativeEvent.layout.y;
              }}
            >
              <View style={styles.headerBlock}>
                <Text style={styles.welcomeText}>Welcome</Text>
                <Text style={styles.subText}>Please login to continue</Text>
                <LinearGradient
                  colors={[appTheme.colors.primary, appTheme.colors.secondary]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.headerAccentLine}
                />
              </View>

              <View
                style={styles.inputContainer}
                onLayout={e => {
                  fieldYRefs.current.email = e.nativeEvent.layout.y;
                }}
              >
                <Text style={styles.inputLabel}>Email Address</Text>
                <View
                  style={[
                    styles.inputWrapper,
                    focusedField === 'email' && styles.inputWrapperFocused,
                    !!emailError && styles.inputWrapperError,
                  ]}
                >
                  <MaterialIcons
                    name="mail-outline"
                    size={20}
                    color={
                      focusedField === 'email'
                        ? appTheme.colors.primary
                        : '#8C948A'
                    }
                    style={styles.inputIcon}
                  />
                  <TextInput
                    placeholder="Enter your email"
                    placeholderTextColor="#9CA3AF"
                    style={styles.input}
                    value={email}
                    onChangeText={text => {
                      setEmail(text);
                      if (emailError) {
                        validateEmail(text);
                      }
                    }}
                    onFocus={() => {
                      setFocusedField('email');
                      focusedFieldRef.current = 'email';
                      if (keyboardPadding > 0) {
                        scrollToField('email');
                      }
                    }}
                    onBlur={() => setFocusedField(null)}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>
                {emailError ? (
                  <Text style={styles.errorText}>{emailError}</Text>
                ) : null}
              </View>

              <View
                style={styles.inputContainer}
                onLayout={e => {
                  fieldYRefs.current.password = e.nativeEvent.layout.y;
                }}
              >
                <Text style={styles.inputLabel}>Password</Text>
                <View
                  style={[
                    styles.inputWrapper,
                    focusedField === 'password' && styles.inputWrapperFocused,
                    !!passwordError && styles.inputWrapperError,
                  ]}
                >
                  <MaterialIcons
                    name="lock-outline"
                    size={20}
                    color={
                      focusedField === 'password'
                        ? appTheme.colors.primary
                        : '#8C948A'
                    }
                    style={styles.inputIcon}
                  />
                  <TextInput
                    placeholder="Enter your password"
                    placeholderTextColor="#9CA3AF"
                    style={styles.input}
                    value={password}
                    onChangeText={text => {
                      setPassword(text);
                      if (passwordError) {
                        setPasswordError('');
                      }
                    }}
                    onFocus={() => {
                      setFocusedField('password');
                      focusedFieldRef.current = 'password';
                      if (keyboardPadding > 0) {
                        scrollToField('password');
                      }
                    }}
                    onBlur={() => setFocusedField(null)}
                    secureTextEntry={!passwordVisible}
                  />
                  <TouchableOpacity
                    onPress={() => setPasswordVisible(!passwordVisible)}
                    style={styles.eyeButton}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    accessibilityLabel={
                      passwordVisible ? 'Hide password' : 'Show password'
                    }
                  >
                    <MaterialIcons
                      name={passwordVisible ? 'visibility' : 'visibility-off'}
                      size={20}
                      color={
                        passwordVisible
                          ? appTheme.colors.primary
                          : appTheme.colors.secondary
                      }
                    />
                  </TouchableOpacity>
                </View>
                {passwordError ? (
                  <Text style={styles.errorText}>{passwordError}</Text>
                ) : null}
              </View>

              <TouchableOpacity
                onPress={handleLogin}
                disabled={loginLoading}
                activeOpacity={0.85}
                style={styles.loginButton}
              >
                <GradientBox
                  colors={[appTheme.colors.primary, appTheme.colors.secondary]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.gradientButton}
                >
                  {loginLoading ? (
                    <ActivityIndicator
                      size="small"
                      color={appTheme.colors.white}
                    />
                  ) : (
                    <Text style={styles.loginButtonText}>LOGIN</Text>
                  )}
                </GradientBox>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
      <CustomDialog
        visible={dialog.visible}
        type={dialog.type}
        icon={dialog.icon}
        title={dialog.title}
        message={dialog.message}
        onClose={closeDialog}
      />
    </GradientBox>
  );

  return loading ? (
    <View style={styles.loadingContainer}>
      <StatusBar barStyle="dark-content" backgroundColor={SCREEN_BG} />
      <ActivityIndicator size="large" color={appTheme.colors.primary} />
    </View>
  ) : (
    renderLoginForm()
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 28,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: SCREEN_BG,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 22,
  },
  logo: {
    width: 210,
    height: 132,
    resizeMode: 'contain',
  },
  formContainer: {
    width: '100%',
    paddingHorizontal: 24,
    paddingVertical: 28,
    backgroundColor: appTheme.colors.white,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: '#EBE4CC',
    elevation: 2,
    shadowColor: '#2D240C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
  },
  headerBlock: {
    alignItems: 'center',
    marginBottom: 24,
  },
  welcomeText: {
    fontSize: 27,
    fontWeight: '700',
    color: appTheme.colors.primary,
    textAlign: 'center',
    letterSpacing: 0.3,
    marginBottom: 5,
  },
  subText: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 12,
  },
  headerAccentLine: {
    width: 44,
    height: 3.5,
    borderRadius: 2,
  },
  inputContainer: {
    marginBottom: 18,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: appTheme.colors.dark,
    marginBottom: 7,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 52,
    borderWidth: 1.2,
    borderColor: '#DCE5D3',
    borderRadius: 14,
    backgroundColor: '#FAFBF9',
    paddingHorizontal: 14,
  },
  inputWrapperFocused: {
    borderColor: appTheme.colors.primary,
    backgroundColor: '#FFFFFF',
  },
  inputWrapperError: {
    borderColor: appTheme.colors.accent,
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    color: appTheme.colors.dark,
    fontSize: 15,
    paddingVertical: 0,
    height: '100%',
  },
  eyeButton: {
    padding: 7,
    borderRadius: 10,
    backgroundColor: '#FFF6E8',
    marginLeft: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loginButton: {
    marginTop: 10,
    borderRadius: 27,
    overflow: 'hidden',
  },
  gradientButton: {
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 27,
  },
  loginButtonText: {
    color: appTheme.colors.white,
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  errorText: {
    color: appTheme.colors.accent,
    fontSize: 12,
    marginTop: 5,
  },
});

export default LoginScreen;
