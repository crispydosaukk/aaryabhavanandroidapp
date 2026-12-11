import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  ActivityIndicator,
  Animated,
  PermissionsAndroid,
  Platform,
  StatusBar,
  Modal,
  Image,
  KeyboardAvoidingView,
} from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GradientBox from '../components/GradientBox';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import appTheme from '../abTheme';
import firestore, { serverTimestamp } from '@react-native-firebase/firestore';
import { useSelector } from 'react-redux';
import moment from 'moment';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import CustomDialog from '../components/CustomDialog';

const ChecklistFormScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const headerTopPadding =
    Math.max(
      insets.top,
      Platform.OS === 'android' ? StatusBar.currentHeight || 28 : 20,
    ) + 10;
  const scrollBottomPadding = Math.max(insets.bottom, 20) + 30;
  const { checklistId, title, reportId } = route.params || {};
  const { user } = useSelector(state => state.user);

  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [answers, setAnswers] = useState({});
  const [showPicker, setShowPicker] = useState({ id: null, mode: 'date' });
  const [pickerValue, setPickerValue] = useState('');
  const [showSuccess, setShowSuccess] = useState(false);
  const [dialog, setDialog] = useState({ visible: false });
  const successAnim = useRef(new Animated.Value(0)).current;

  const closeDialog = () => setDialog(prev => ({ ...prev, visible: false }));
  const showDialog = (cfg) => setDialog({ visible: true, ...cfg });

  useEffect(() => {
    let isCancelled = false;

    const buildInitialAnswers = async (docData) => {
      const initialAnswers = {};
      docData.questions.forEach(q => {
        let defaultVal = '';
        const questionLower = (q.question || '').toLowerCase();

        if (q.type === 'date' || questionLower === 'date' || questionLower === 'date*') {
          defaultVal = moment().format('MM/DD/YYYY');
        } else if (q.type === 'time' || questionLower === 'time' || questionLower === 'time*') {
          defaultVal = moment().format('hh:mm A');
        } else if (questionLower.includes('name of the branch') || questionLower.includes('branch name')) {
          defaultVal = user?.restaurantName || user?.name || '';
        }

        initialAnswers[q.id] = defaultVal;
      });

      if (reportId) {
        let reportSnap = null;
        try {
          reportSnap = await firestore().collection('checklist_reports').doc(reportId).get({ source: 'cache' });
        } catch (e) {
          reportSnap = null;
        }
        if (!reportSnap || !reportSnap.exists) {
          reportSnap = await firestore().collection('checklist_reports').doc(reportId).get();
        }
        if (reportSnap && reportSnap.exists) {
          const reportData = reportSnap.data();
          if (reportData.answers) {
            reportData.answers.forEach(a => {
              initialAnswers[a.questionId] = a.answer;
            });
          }
        }
      }

      return initialAnswers;
    };

    const fetchChecklist = async () => {
      let servedFromCache = false;
      try {
        // Show cached checklist immediately if available
        try {
          const cachedDoc = await firestore().collection('checklists').doc(checklistId).get({ source: 'cache' });
          if (!isCancelled && cachedDoc.exists) {
            const cachedData = cachedDoc.data();
            if (cachedData?.questions?.length > 0) {
              setQuestions(cachedData.questions);
              const cachedAnswers = await buildInitialAnswers(cachedData);
              if (!isCancelled) {
                setAnswers(cachedAnswers);
                setLoading(false);
                servedFromCache = true;
              }
            }
          }
        } catch (cacheErr) {
          // Cache miss is expected on first open
        }

        const docSnap = await firestore().collection('checklists').doc(checklistId).get();
        if (isCancelled) return;
        if (docSnap.exists) {
          const data = docSnap.data();
          if (data.questions && data.questions.length > 0) {
            if (!servedFromCache) {
              setQuestions(data.questions);
              const initialAnswers = await buildInitialAnswers(data);
              if (!isCancelled) {
                setAnswers(initialAnswers);
              }
            }
          }
        }
      } catch (error) {
        console.error('Failed to fetch checklist', error);
        if (!isCancelled && !servedFromCache) {
          showDialog({
            type: 'error',
            title: 'Load Failed',
            message: 'Failed to load checklist data.',
          });
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };
    if (checklistId) {
      fetchChecklist();
    } else {
      setLoading(false);
    }
    return () => {
      isCancelled = true;
    };
  }, [checklistId, reportId]);

  const handleAnswerChange = (questionId, value) => {
    setAnswers(prev => ({ ...prev, [questionId]: value }));
  };

  const handleMultipleSelect = (questionId, option) => {
    setAnswers(prev => ({ ...prev, [questionId]: option }));
  };

  const handleDateConfirm = (selectedFormatted) => {
    const id = showPicker.id;
    setShowPicker({ id: null, mode: 'date' });
    if (id && selectedFormatted) {
      handleAnswerChange(id, selectedFormatted);
    }
  };

  const handleDateCancel = () => {
    setShowPicker({ id: null, mode: 'date' });
  };

  const openPicker = (id, mode) => {
    const currentVal = answers[id] || (mode === 'time' ? moment().format('hh:mm A') : moment().format('MM/DD/YYYY'));
    setPickerValue(currentVal);
    setShowPicker({ id, mode });
  };

  const handleImagePick = (questionId) => {
    showDialog({
      type: 'info',
      icon: 'camera-plus-outline',
      title: 'Upload Photo',
      message: 'Choose how you would like to add this photo',
      options: [
        {
          text: 'Take Photo',
          subtitle: 'Capture a new photo with your camera',
          icon: 'camera-outline',
          bg: '#EAF3E6',
          color: appTheme.colors.primary,
          onPress: async () => {
            if (Platform.OS === 'android') {
              try {
                const granted = await PermissionsAndroid.request(
                  PermissionsAndroid.PERMISSIONS.CAMERA,
                  {
                    title: 'Camera Permission',
                    message: 'App needs access to your camera to take photos.',
                    buttonNeutral: 'Ask Me Later',
                    buttonNegative: 'Cancel',
                    buttonPositive: 'OK',
                  }
                );
                if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
                  showDialog({
                    type: 'warning',
                    icon: 'camera-off-outline',
                    title: 'Permission Denied',
                    message: 'Camera permission is required to take photos.',
                  });
                  return;
                }
              } catch (err) {
                console.warn(err);
                return;
              }
            }

            launchCamera(
              { mediaType: 'photo', includeBase64: true, maxWidth: 800, maxHeight: 800, quality: 0.6, saveToPhotos: false },
              (response) => {
                if (response.didCancel) return;
                if (response.errorCode) {
                  showDialog({
                    type: 'error',
                    title: 'Camera Error',
                    message: response.errorMessage || 'Unknown error occurred',
                  });
                  return;
                }
                if (response.assets && response.assets.length > 0) {
                  const base64Str = `data:${response.assets[0].type};base64,${response.assets[0].base64}`;
                  handleAnswerChange(questionId, base64Str);
                }
              }
            );
          },
        },
        {
          text: 'Choose from Gallery',
          subtitle: 'Select an existing image from your device',
          icon: 'image-multiple-outline',
          bg: '#FFF2E3',
          color: appTheme.colors.secondary,
          onPress: () => {
            launchImageLibrary(
              { mediaType: 'photo', includeBase64: true, maxWidth: 800, maxHeight: 800, quality: 0.6 },
              (response) => {
                if (response.didCancel) return;
                if (response.errorCode) {
                  showDialog({
                    type: 'error',
                    title: 'Gallery Error',
                    message: response.errorMessage || 'Unknown error occurred',
                  });
                  return;
                }
                if (response.assets && response.assets.length > 0) {
                  const base64Str = `data:${response.assets[0].type};base64,${response.assets[0].base64}`;
                  handleAnswerChange(questionId, base64Str);
                }
              }
            );
          },
        },
      ],
      buttons: [{ text: 'Cancel', style: 'cancel' }],
    });
  };

  const submitChecklist = async () => {
    // Validate required questions (guard whitespace strings cleanly)
    const missingIndex = questions.findIndex(q => {
      if (q.required === false) return false;
      const val = answers[q.id];
      if (val === undefined || val === null) return true;
      if (typeof val === 'string' && !val.trim()) return true;
      return false;
    });
    if (missingIndex !== -1) {
      showDialog({
        type: 'warning',
        icon: 'clipboard-alert-outline',
        title: 'Incomplete Checklist',
        message: `Please answer Q${missingIndex + 1} before submitting.`,
      });
      return;
    }

    setSubmitting(true);
    try {
      const reportData = {
        checklistId,
        checklistTitle: title,
        submittedByEmail: user?.email || 'Unknown',
        submittedByName: user?.name || 'Unknown',
        updatedAt: serverTimestamp(),
        answers: questions.map(q => ({
          questionId: q.id,
          question: q.question || '',
          type: q.type || 'text',
          answer: answers[q.id] ?? '',
        }))
      };

      if (!reportId) {
        reportData.submittedAt = serverTimestamp();
      }

      if (reportId) {
        await firestore().collection('checklist_reports').doc(reportId).update(reportData);
      } else {
        await firestore().collection('checklist_reports').add(reportData);
      }
      
      // Show success popup
      successAnim.setValue(0);
      setShowSuccess(true);
      Animated.timing(successAnim, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }).start();

      // Auto dismiss and navigate
      setTimeout(() => {
        Animated.timing(successAnim, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }).start(() => {
          setShowSuccess(false);
          navigation.goBack();
        });
      }, 2000);
    } catch (error) {
      console.error('Failed to submit report', error);
      showDialog({
        type: 'error',
        title: 'Submission Failed',
        message: 'Failed to submit checklist. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const SuccessPopup = () => (
    showSuccess && (
      <Animated.View 
        style={[
          styles.successPopupContainer,
          {
            opacity: successAnim,
            transform: [
              {
                scale: successAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.8, 1],
                }),
              },
            ],
          },
        ]}
      >
        <View style={styles.successPopup}>
          <MaterialIcons name="check-circle" size={60} color={appTheme.colors.primary} />
          <Text style={styles.successPopupTitle}>Submitted Successfully!</Text>
          <Text style={styles.successPopupText}>Your checklist has been saved.</Text>
        </View>
      </Animated.View>
    )
  );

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
      <Text style={styles.headerTitle} numberOfLines={1}>{title || 'Checklist'}</Text>
      <View style={{ width: 32 }} />
    </GradientBox>
  );

  const renderQuestion = (q, index) => {
    const isLast = index === questions.length - 1;
    return (
      <View key={q.id} style={[styles.questionSection, isLast && styles.questionSectionLast]}>
        <View style={styles.questionHeader}>
          <View style={styles.questionBadge}>
            <Text style={styles.questionBadgeText}>Q{index + 1}</Text>
          </View>
          <Text style={styles.questionText}>{q.question}</Text>
        </View>

        {q.type === 'multiple' && (
          <View style={styles.optionsContainer}>
            {(q.options || []).map((opt, i) => {
              const isSelected = answers[q.id] === opt;
              return (
                <TouchableOpacity
                  key={i}
                  style={[styles.optionRow, isSelected && styles.optionRowSelected]}
                  onPress={() => handleMultipleSelect(q.id, opt)}
                >
                  <MaterialIcons 
                    name={isSelected ? 'check-circle' : 'radio-button-unchecked'} 
                    size={24} 
                    color={isSelected ? appTheme.colors.primary : appTheme.colors.dark + '50'} 
                  />
                  <Text style={[styles.optionText, isSelected && styles.optionTextSelected]}>{opt}</Text>
                </TouchableOpacity>
              );
            })}
            {q.allowOther && (
              <View style={styles.optionRow}>
                <MaterialIcons name="edit" size={24} color={appTheme.colors.dark + '50'} />
                <TextInput
                  style={styles.textInputSmall}
                  placeholder="Other..."
                  placeholderTextColor={appTheme.colors.dark + '60'}
                  value={!q.options?.includes(answers[q.id]) && answers[q.id] ? answers[q.id] : ''}
                  onChangeText={(val) => handleAnswerChange(q.id, val)}
                  onFocus={() => {
                    if (q.options?.includes(answers[q.id])) {
                      handleAnswerChange(q.id, '');
                    }
                  }}
                />
              </View>
            )}
          </View>
        )}

        {(q.type === 'text' || q.type === 'number' || !['multiple', 'image', 'date', 'time', 'yesno', 'boolean'].includes(q.type)) && (
          <TextInput
            style={q.type === 'number' ? styles.numberInput : styles.textInput}
            placeholder={q.type === 'number' ? 'Enter number...' : 'Type your answer here...'}
            placeholderTextColor={appTheme.colors.dark + '60'}
            multiline={q.type !== 'number'}
            numberOfLines={q.type === 'number' ? 1 : 3}
            keyboardType={q.type === 'number' ? 'numeric' : 'default'}
            value={String(answers[q.id] ?? '')}
            onChangeText={(val) => handleAnswerChange(q.id, val)}
          />
        )}

        {(q.type === 'yesno' || q.type === 'boolean') && (
          <View style={styles.optionsContainer}>
            {['Yes', 'No'].map((opt) => {
              const isSelected = answers[q.id] === opt;
              return (
                <TouchableOpacity
                  key={opt}
                  style={[styles.optionRow, isSelected && styles.optionRowSelected]}
                  onPress={() => handleMultipleSelect(q.id, opt)}
                >
                  <MaterialIcons
                    name={isSelected ? 'check-circle' : 'radio-button-unchecked'}
                    size={24}
                    color={isSelected ? appTheme.colors.primary : appTheme.colors.dark + '50'}
                  />
                  <Text style={[styles.optionText, isSelected && styles.optionTextSelected]}>{opt}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {q.type === 'image' && (
          <TouchableOpacity style={styles.imageUploadBox} onPress={() => handleImagePick(q.id)}>
            {answers[q.id] && (String(answers[q.id]).startsWith('data:image') || String(answers[q.id]).startsWith('http')) ? (
              <>
                <Image source={{ uri: answers[q.id] }} style={{ width: '100%', height: 150, borderRadius: 8, marginBottom: 8 }} resizeMode="cover" />
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <MaterialIcons name="edit" size={20} color={appTheme.colors.primary} />
                  <Text style={[styles.imageUploadText, { marginTop: 0, marginLeft: 4, color: appTheme.colors.primary }]}>Change Image</Text>
                </View>
              </>
            ) : (
              <>
                <MaterialIcons name="add-a-photo" size={32} color={appTheme.colors.dark + '50'} />
                <Text style={styles.imageUploadText}>Tap to upload image</Text>
              </>
            )}
          </TouchableOpacity>
        )}

        {(q.type === 'date' || q.type === 'time') && (
          <TouchableOpacity 
            style={styles.inputWithIconBox} 
            onPress={() => openPicker(q.id, q.type)}
            activeOpacity={0.7}
          >
            <MaterialIcons 
              name={q.type === 'date' ? 'calendar-today' : 'access-time'} 
              size={20} 
              color={appTheme.colors.primary} 
              style={{ marginRight: 8 }}
            />
            <Text style={[styles.iconTextInput, !answers[q.id] && { color: appTheme.colors.dark + '60' }]}>
              {answers[q.id] || (q.type === 'date' ? "MM/DD/YYYY" : "--:--")}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
        <Header />
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={appTheme.colors.primary} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <View style={{ flex: 1, position: 'relative' }}>
        <Header />
        {questions.length === 0 ? (
          <View style={styles.centerContainer}>
            <Text style={styles.noQuestionsText}>No questions configured for this checklist.</Text>
          </View>
        ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottomPadding }]}
          showsVerticalScrollIndicator={true}
          bounces={true}
          alwaysBounceVertical={true}
          scrollEnabled={true}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="never"
        >
          <View style={styles.formCard}>
            {questions.map((q, i) => renderQuestion(q, i))}
          </View>

          <TouchableOpacity 
            style={styles.submitButton}
            onPress={submitChecklist}
            disabled={submitting}
            activeOpacity={0.85}
          >
            <GradientBox
              colors={[appTheme.colors.primary, appTheme.colors.secondary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.submitGradient}
            >
              {submitting ? (
                <ActivityIndicator color="white" />
              ) : (
                <>
                  <MaterialIcons name="check-circle-outline" size={20} color="white" />
                  <Text style={styles.submitButtonText}>SUBMIT CHECKLIST</Text>
                </>
              )}
            </GradientBox>
          </TouchableOpacity>
        </ScrollView>
        </KeyboardAvoidingView>
      )}
        
        <Modal
          visible={!!showPicker.id}
          transparent
          animationType="fade"
          onRequestClose={handleDateCancel}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalDialog}>
              <Text style={styles.modalDialogTitle}>
                {showPicker.mode === 'time' ? 'Select Time' : 'Select Date'}
              </Text>
              <TextInput
                style={styles.modalDialogInput}
                value={pickerValue}
                onChangeText={setPickerValue}
                placeholder={showPicker.mode === 'time' ? 'hh:mm A' : 'MM/DD/YYYY'}
                placeholderTextColor={appTheme.colors.dark + '60'}
              />
              <TouchableOpacity 
                style={styles.modalQuickBtn} 
                onPress={() => setPickerValue(showPicker.mode === 'time' ? moment().format('hh:mm A') : moment().format('MM/DD/YYYY'))}
              >
                <Text style={styles.modalQuickBtnText}>
                  {showPicker.mode === 'time' ? 'Set to Current Time' : 'Set to Today'}
                </Text>
              </TouchableOpacity>
              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.modalCancelBtn} onPress={handleDateCancel}>
                  <Text style={styles.modalCancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.modalConfirmBtn} onPress={() => handleDateConfirm(pickerValue)}>
                  <Text style={styles.modalConfirmBtnText}>Confirm</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        <SuccessPopup />
        <CustomDialog
          visible={dialog.visible}
          type={dialog.type}
          icon={dialog.icon}
          title={dialog.title}
          message={dialog.message}
          options={dialog.options}
          buttons={dialog.buttons}
          onClose={closeDialog}
        />
      </View>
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
    justifyContent: 'center',
    alignItems: 'center',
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
  scrollView: {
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
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 42,
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#E6ECE0',
  },
  questionSection: {
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF1E9',
  },
  questionSectionLast: {
    borderBottomWidth: 0,
  },
  questionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  questionBadge: {
    backgroundColor: '#EAF3E6',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    marginRight: 10,
    marginTop: 2,
  },
  questionBadgeText: {
    color: appTheme.colors.primary,
    fontWeight: '800',
    fontSize: 12,
  },
  questionText: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: '700',
    color: appTheme.colors.dark,
    lineHeight: 22,
  },
  optionsContainer: {
    marginTop: 4,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 8,
    backgroundColor: '#F8FAF5',
    borderWidth: 1,
    borderColor: '#E5EBDD',
  },
  optionRowSelected: {
    backgroundColor: '#EDF6EA',
    borderColor: appTheme.colors.primary,
  },
  optionText: {
    marginLeft: 12,
    fontSize: 15,
    color: appTheme.colors.dark,
  },
  optionTextSelected: {
    fontWeight: '700',
    color: appTheme.colors.primary,
  },
  textInput: {
    backgroundColor: '#F8FAF5',
    borderWidth: 1,
    borderColor: '#DCE4D3',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: appTheme.colors.dark,
    textAlignVertical: 'top',
    minHeight: 82,
  },
  numberInput: {
    backgroundColor: '#F8FAF5',
    borderWidth: 1,
    borderColor: '#DCE4D3',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: appTheme.colors.dark,
    height: 48,
  },
  inputWithIconBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAF5',
    borderWidth: 1,
    borderColor: '#DCE4D3',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
  },
  iconTextInput: {
    flex: 1,
    fontSize: 15,
    color: appTheme.colors.dark,
  },
  textInputSmall: {
    flex: 1,
    marginLeft: 8,
    fontSize: 15,
    padding: 0,
    color: appTheme.colors.dark,
  },
  imageUploadBox: {
    backgroundColor: '#F6F9F2',
    borderWidth: 1.5,
    borderColor: '#C9D6BF',
    borderStyle: 'dashed',
    borderRadius: 14,
    padding: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageUploadText: {
    marginTop: 8,
    color: appTheme.colors.primary,
    fontWeight: '600',
    fontSize: 14,
  },
  submitButton: {
    marginTop: 18,
    borderRadius: 24,
    overflow: 'hidden',
  },
  submitGradient: {
    flexDirection: 'row',
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
  },
  submitButtonText: {
    color: 'white',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginLeft: 8,
  },
  noQuestionsText: {
    fontSize: 16,
    color: appTheme.colors.dark + '80',
  },
  successPopupContainer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 1000,
    padding: 16,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  successPopup: {
    backgroundColor: 'white',
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
    width: '85%',
    borderWidth: 1,
    borderColor: '#E6ECE0',
  },
  successPopupTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: appTheme.colors.dark,
    marginTop: 16,
    marginBottom: 8,
  },
  successPopupText: {
    fontSize: 14,
    color: appTheme.colors.dark + '80',
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalDialog: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 340,
    borderWidth: 1,
    borderColor: '#E6ECE0',
  },
  modalDialogTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: appTheme.colors.dark,
    marginBottom: 16,
    textAlign: 'center',
  },
  modalDialogInput: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    color: appTheme.colors.dark,
    backgroundColor: '#fafafa',
    textAlign: 'center',
    marginBottom: 12,
  },
  modalQuickBtn: {
    alignSelf: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: appTheme.colors.pastelPeach,
    borderRadius: 8,
    marginBottom: 16,
  },
  modalQuickBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: appTheme.colors.dark,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#f5f5f5',
    alignItems: 'center',
  },
  modalCancelBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: appTheme.colors.dark + '80',
  },
  modalConfirmBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: appTheme.colors.primary,
    alignItems: 'center',
  },
  modalConfirmBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: 'white',
  },
});

export default ChecklistFormScreen;
