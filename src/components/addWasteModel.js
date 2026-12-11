// components/AddWasteModal.js
import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    Modal,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    Image,
    ActivityIndicator,
    Pressable,
    PermissionsAndroid,
    Platform,
    StatusBar,
    KeyboardAvoidingView,
    ScrollView,
} from 'react-native';
import { launchImageLibrary, launchCamera } from 'react-native-image-picker';
import ImageResizer from 'react-native-image-resizer';
import Toast from 'react-native-toast-message';
import SearchableDropdown from './searchableDropdown';
import appTheme from '../abTheme';
import Icon from 'react-native-vector-icons/MaterialIcons';
import firestore, { serverTimestamp } from '@react-native-firebase/firestore';
import storage from '@react-native-firebase/storage';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { check, request, PERMISSIONS, RESULTS } from 'react-native-permissions';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import CustomDialog from './CustomDialog';

const WASTE_ITEMS_CACHE_KEY = 'waste_dropdown_items_cache_v1';
let cachedWasteDropdownItems = null;

const AddWasteModal = ({ visible, onClose, userId }) => {
    const insets = useSafeAreaInsets();
    const [formData, setFormData] = useState({
        itemName: '',
        selectedItem: null,
        wastedQuantity: '',
        unit: '',
        description: '',
        reason: '',
        estimatedValue: '',
    });
    const [image, setImage] = useState(null);
    const [loading, setLoading] = useState(false);
    const [items, setItems] = useState([]);
    const [loadingItems, setLoadingItems] = useState(false);
    const [showImagePicker, setShowImagePicker] = useState(false);
    const [dialog, setDialog] = useState({ visible: false });
    const [modalLayoutTick, setModalLayoutTick] = useState(0);

    const closeDialog = () => setDialog(prev => ({ ...prev, visible: false }));
    const showDialog = (cfg) => setDialog({ visible: true, ...cfg });

    const wasteReasons = [
        'Overproduction',
        'Quality Issues',
        'Expiration',
        'Customer Cancellation',
        'Storage Issues',
        'Preparation Error',
        'Other'
    ];

    useEffect(() => {
        if (visible) {
            resetForm();
            if (!cachedWasteDropdownItems || cachedWasteDropdownItems.length === 0) {
                fetchItems();
            } else {
                setItems(cachedWasteDropdownItems);
            }
        }
    }, [visible]);

    const fetchItems = async () => {
        if (cachedWasteDropdownItems && cachedWasteDropdownItems.length > 0) {
            setItems(cachedWasteDropdownItems);
            setLoadingItems(false);
            return;
        }

        let hasWarmCache = false;
        try {
            const cachedJson = await AsyncStorage.getItem(WASTE_ITEMS_CACHE_KEY);
            if (cachedJson) {
                const parsed = JSON.parse(cachedJson);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    cachedWasteDropdownItems = parsed;
                    setItems(parsed);
                    hasWarmCache = true;
                }
            }
        } catch (e) {
            // Ignore cache read failures
        }

        if (!hasWarmCache) {
            setLoadingItems(true);
        }

        try {
            const timeoutPromise = new Promise((_, reject) =>
                setTimeout(() => reject(new Error('Dropdown items fetch timed out')), 12000)
            );

            // Fetch inventoryItems and ingredients in parallel (use cache-first if offline)
            const [inventorySnapshot, ingredientsSnapshot] = await Promise.race([
                Promise.all([
                    firestore().collection('inventoryItems').get(),
                    firestore().collection('ingredients').get(),
                ]),
                timeoutPromise,
            ]);

            const seenTitles = new Set();
            const uniqueItems = [];

            inventorySnapshot.docs.forEach(doc => {
                const d = doc.data();
                const title = d?.title;
                if (title && !seenTitles.has(title)) {
                    seenTitles.add(title);
                    uniqueItems.push({
                        id: doc.id,
                        title,
                        units: d.units || '',
                        sellingPrice: d.sellingPrice ?? 0,
                        type: 'inventory',
                    });
                }
            });

            ingredientsSnapshot.docs.forEach(doc => {
                const d = doc.data();
                const title = d?.title || d?.name;
                if (title && !seenTitles.has(title)) {
                    seenTitles.add(title);
                    uniqueItems.push({
                        id: doc.id,
                        title,
                        units: d.units || '',
                        sellingPrice: d.sellingPrice ?? d.price ?? 0,
                        type: 'ingredient',
                    });
                }
            });

            cachedWasteDropdownItems = uniqueItems;
            setItems(uniqueItems);
            AsyncStorage.setItem(WASTE_ITEMS_CACHE_KEY, JSON.stringify(uniqueItems)).catch(() => {});
        } catch (error) {
            console.error('Error fetching items:', error);
            if (!hasWarmCache) {
                showToast('error', 'Error', 'Failed to load items');
            }
        } finally {
            setLoadingItems(false);
        }
    };

    const resetForm = () => {
        setFormData({
            itemName: '',
            selectedItem: null,
            wastedQuantity: '',
            unit: '',
            description: '',
            reason: '',
            estimatedValue: '',
        });
        setImage(null);
    };

    const showToast = (type, text1, text2) => {
        Toast.show({
            type,
            text1,
            text2,
            visibilityTime: 3000,
            autoHide: true,
        });
    };

    const handleItemSelect = (item) => {
        setFormData(prev => ({
            ...prev,
            selectedItem: item,
            itemName: item.title,
            unit: item.units || '',
            estimatedValue: (parseFloat(item.sellingPrice) || 0).toString()
        }));
    };

    const handleImagePicker = () => {
        setShowImagePicker(true);
    };

    // Update your selectImage function:
    const selectImage = async (useCamera = false) => {
        const options = {
            mediaType: 'photo',
            quality: 0.8,
            maxWidth: 1024,
            maxHeight: 1024,
            includeBase64: false,
            saveToPhotos: true,
        };

        const callback = (response) => {
            if (response.didCancel) return;
            if (response.errorCode) {
                console.log(response.errorMessage, "error in image picker");
                showDialog({
                    type: 'error',
                    title: 'Image Picker Error',
                    message: response.errorMessage || 'Could not select image.',
                });
                return;
            }

            if (response.assets && response.assets.length > 0) {
                const imageUri = response.assets[0].uri;
                compressImage(imageUri);
            }
        };

        if (useCamera) {
            try {
                if (Platform.OS === 'android') {
                    // For Android
                    const granted = await PermissionsAndroid.request(
                        PermissionsAndroid.PERMISSIONS.CAMERA,
                        {
                            title: "Camera Permission",
                            message: "This app needs access to your camera",
                            buttonNeutral: "Ask Me Later",
                            buttonNegative: "Cancel",
                            buttonPositive: "OK"
                        }
                    );

                    if (granted === PermissionsAndroid.RESULTS.GRANTED) {
                        launchCamera(options, callback);
                    } else {
                        showDialog({
                            type: 'warning',
                            icon: 'camera-off-outline',
                            title: 'Permission Denied',
                            message: 'Camera permission is required to take photos.',
                        });
                    }
                } else {
                    // For iOS
                    const cameraPermission = await check(PERMISSIONS.IOS.CAMERA);

                    if (cameraPermission === RESULTS.GRANTED) {
                        launchCamera(options, callback);
                    } else {
                        const result = await request(PERMISSIONS.IOS.CAMERA);
                        if (result === RESULTS.GRANTED) {
                            launchCamera(options, callback);
                        } else {
                            showDialog({
                                type: 'warning',
                                icon: 'camera-off-outline',
                                title: 'Permission Denied',
                                message: 'Camera permission is required to take photos.',
                            });
                        }
                    }
                }
            } catch (err) {
                console.warn(err);
                showDialog({
                    type: 'error',
                    title: 'Permission Error',
                    message: 'Failed to request camera permission.',
                });
            }
        } else {
            launchImageLibrary(options, callback);
        }

        setShowImagePicker(false);
    };

    const compressImage = async (uri) => {
        try {
            const compressedImage = await ImageResizer.createResizedImage(
                uri,
                800,
                800,
                'JPEG',
                80,
                0,
                undefined,
                false,
                { mode: 'contain', onlyScaleDown: true }
            );
            setImage(compressedImage);
        } catch (error) {
            console.error('Image compression error:', error);
            setImage({ uri });
        }
    };

    const uploadImage = async () => {
        if (!image) return null;

        try {
            const filename = `waste_images/${userId}/${Date.now()}.jpg`;
            const reference = storage().ref(filename);

            // For Android, we need to convert the file URI to a Blob
            const response = await fetch(image.uri);
            const blob = await response.blob();

            await reference.put(blob);
            const downloadURL = await reference.getDownloadURL();

            return downloadURL;
        } catch (error) {
            console.error('Image upload error:', error);
            throw error;
        }
    };

    const calculateEstimatedValue = () => {
        const quantity = parseFloat(formData.wastedQuantity) || 0;
        const basePrice = formData.selectedItem?.sellingPrice ||
            parseFloat(formData.estimatedValue) || 0;
        return (quantity * basePrice).toFixed(2);
    };

    const validateForm = () => {
        if (!formData.itemName.trim()) {
            showToast('error', 'Validation Error', 'Please enter item name');
            return false;
        }

        if (!formData.wastedQuantity.trim() || isNaN(formData.wastedQuantity) || parseFloat(formData.wastedQuantity) <= 0) {
            showToast('error', 'Validation Error', 'Please enter valid wasted quantity');
            return false;
        }

        if (!formData.reason.trim()) {
            showToast('error', 'Validation Error', 'Please select a reason for waste');
            return false;
        }

        return true;
    };

    const handleSubmit = async () => {
        if (!validateForm()) return;

        setLoading(true);
        try {
            let imageUrl = null;
            if (image) {
                imageUrl = await uploadImage();
            }

            const wasteData = {
                userId,
                itemName: formData.itemName.trim(),
                selectedItemId: formData.selectedItem?.id || null,
                itemType: formData.selectedItem?.type || 'custom',
                wastedQuantity: parseFloat(formData.wastedQuantity),
                unit: formData.unit.trim() || 'pcs',
                description: formData.description.trim(),
                reason: formData.reason,
                estimatedValue: calculateEstimatedValue(),
                imageUrl,
                createdAt: serverTimestamp(),
                date: new Date().toISOString().split('T')[0],
            };

            await firestore()
                .collection('wastage')
                .add(wasteData);

            showToast('success', 'Success', 'Waste item added successfully');
            onClose();
            resetForm();
        } catch (error) {
            console.error('Error adding waste item:', error);
            showToast('error', 'Error', 'Failed to add waste item');
        } finally {
            setLoading(false);
        }
    };

    const renderImagePicker = () => (
        <Modal
            visible={showImagePicker}
            transparent
            animationType="fade"
            onRequestClose={() => setShowImagePicker(false)}
        >
            <Pressable
                style={styles.imagePickerOverlay}
                onPress={() => setShowImagePicker(false)}
            >
                <View style={styles.imagePickerModal}>
                    <Text style={styles.imagePickerTitle}>Select Image</Text>
                    <TouchableOpacity
                        style={styles.imagePickerOption}
                        onPress={() => selectImage(true)}
                    >
                        <Icon name="photo-camera" size={24} color={appTheme.colors.primary} />
                        <Text style={styles.imagePickerText}>Take Photo</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.imagePickerOption}
                        onPress={() => selectImage(false)}
                    >
                        <Icon name="image" size={24} color={appTheme.colors.primary} />
                        <Text style={styles.imagePickerText}>Choose from Gallery</Text>
                    </TouchableOpacity>
                </View>
            </Pressable>
        </Modal>
    );

    const headerTopPadding =
        Math.max(
            insets.top,
            Platform.OS === 'android'
                ? StatusBar.currentHeight || 28
                : 48,
        ) + 10;
    const formBottomPadding = Math.max(insets.bottom, 24) + 32;

    if (!visible) {
        return null;
    }

    const FormContainer = Platform.OS === 'ios' ? KeyboardAvoidingView : View;
    const formContainerProps =
        Platform.OS === 'ios'
            ? { style: { flex: 1, minHeight: 0 }, behavior: 'padding' }
            : { style: { flex: 1, minHeight: 0 } };

    return (
        <Modal
            visible={visible}
            animationType="slide"
            transparent={false}
            statusBarTranslucent={true}
            onShow={() => setModalLayoutTick(t => t + 1)}
            onRequestClose={onClose}
        >
            <View style={styles.container}>
                <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
                <View style={[styles.header, { paddingTop: headerTopPadding }]}>
                    <View style={styles.headerTextWrap}>
                        <Text style={styles.title}>Add Waste Item</Text>
                        <Text style={styles.subtitle}>Record wasted stock and details</Text>
                    </View>
                    <TouchableOpacity
                        onPress={onClose}
                        style={styles.closeButton}
                        activeOpacity={0.7}
                        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    >
                        <Icon name="close" size={20} color={appTheme.colors.dark} />
                    </TouchableOpacity>
                </View>

                <FormContainer {...formContainerProps}>
                    <ScrollView
                        style={styles.form}
                        showsVerticalScrollIndicator={true}
                        contentContainerStyle={[
                            styles.scrollContent,
                            { paddingBottom: formBottomPadding + (modalLayoutTick > 0 ? 1 : 0) },
                        ]}
                        keyboardShouldPersistTaps="handled"
                        keyboardDismissMode="on-drag"
                        overScrollMode="always"
                        bounces={true}
                        alwaysBounceVertical={true}
                        scrollEnabled={true}
                        contentInsetAdjustmentBehavior="never"
                    >
                    <View style={styles.formCard}>
                        <View style={styles.section}>
                            <Text style={styles.label}>Item Name *</Text>
                            <SearchableDropdown
                                items={items}
                                onItemSelect={handleItemSelect}
                                placeholder="Search or enter item name"
                                loading={loadingItems}
                                value={formData.itemName}
                                onChangeText={(text) => setFormData(prev => ({ ...prev, itemName: text }))}
                            />
                        </View>

                        <View style={styles.row}>
                            <View style={[styles.section, { flex: 2 }]}>
                                <Text style={styles.label}>Wasted Quantity *</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="Enter quantity"
                                    placeholderTextColor="#9AA295"
                                    value={formData.wastedQuantity}
                                    onChangeText={(text) => setFormData(prev => ({ ...prev, wastedQuantity: text.replace(/[^0-9.]/g, '') }))}
                                    keyboardType="numeric"
                                />
                            </View>
                            <View style={[styles.section, { flex: 1, marginLeft: appTheme.spacing.sm }]}>
                                <Text style={styles.label}>Unit</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="kg, pcs..."
                                    placeholderTextColor="#9AA295"
                                    value={formData.unit}
                                    onChangeText={(text) => setFormData(prev => ({ ...prev, unit: text }))}
                                />
                            </View>
                        </View>

                        <View style={styles.section}>
                            <Text style={styles.label}>Estimated Value (£)</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="Estimated value"
                                placeholderTextColor="#9AA295"
                                value={formData.estimatedValue}
                                onChangeText={(text) => setFormData(prev => ({ ...prev, estimatedValue: text.replace(/[^0-9.]/g, '') }))}
                                keyboardType="numeric"
                            />
                        </View>

                        <View style={styles.section}>
                            <Text style={styles.label}>Reason for Waste *</Text>
                            <View style={styles.reasonWrap}>
                                {wasteReasons.map((reason) => (
                                    <TouchableOpacity
                                        key={reason}
                                        style={[
                                            styles.reasonChip,
                                            formData.reason === reason && styles.reasonChipActive
                                        ]}
                                        onPress={() => setFormData(prev => ({ ...prev, reason }))}
                                    >
                                        <Text style={[
                                            styles.reasonChipText,
                                            formData.reason === reason && styles.reasonChipTextActive
                                        ]}>
                                            {reason}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>

                        <View style={styles.section}>
                            <Text style={styles.label}>Description</Text>
                            <TextInput
                                style={[styles.input, styles.textArea]}
                                placeholder="Additional details about the waste"
                                placeholderTextColor="#9AA295"
                                value={formData.description}
                                onChangeText={(text) => setFormData(prev => ({ ...prev, description: text }))}
                                multiline
                                numberOfLines={4}
                            />
                        </View>

                        <View style={[styles.section, { marginBottom: 0 }]}>
                            <Text style={styles.label}>Photo</Text>
                            <TouchableOpacity
                                style={styles.imageButton}
                                onPress={handleImagePicker}
                                activeOpacity={0.7}
                            >
                                {image ? (
                                    <Image
                                        source={{ uri: image.uri }}
                                        style={styles.selectedImage}
                                        resizeMode="cover"
                                    />
                                ) : (
                                    <View style={styles.imagePlaceholder}>
                                        <View style={styles.photoIconBadge}>
                                            <Icon name="photo-camera" size={24} color={appTheme.colors.primary} />
                                        </View>
                                        <Text style={styles.imageButtonText}>Add Photo</Text>
                                    </View>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>

                    <TouchableOpacity
                        style={[styles.submitButton, loading && styles.submitButtonDisabled]}
                        onPress={handleSubmit}
                        disabled={loading}
                        activeOpacity={0.85}
                    >
                        {loading ? (
                            <ActivityIndicator color={appTheme.colors.white} />
                        ) : (
                            <Text style={styles.submitButtonText}>ADD WASTE ITEM</Text>
                        )}
                    </TouchableOpacity>
                        </ScrollView>
                    </FormContainer>

                {renderImagePicker()}
                <Toast />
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
        </Modal>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F5F6F1',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingBottom: 14,
        paddingHorizontal: 20,
        backgroundColor: appTheme.colors.white,
        borderBottomWidth: 1,
        borderBottomColor: '#EAEDE6',
        zIndex: 2,
    },
    headerTextWrap: {
        flex: 1,
        marginRight: 12,
    },
    title: {
        fontSize: 20,
        fontWeight: '800',
        color: appTheme.colors.dark,
    },
    subtitle: {
        fontSize: 12,
        color: '#6C7567',
        marginTop: 2,
        fontWeight: '500',
    },
    closeButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#F3F4F1',
        alignItems: 'center',
        justifyContent: 'center',
    },
    form: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: 42,
    },
    formCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingVertical: 18,
        borderWidth: 1,
        borderColor: '#E6ECE0',
        marginBottom: 16,
    },
    section: {
        marginBottom: 16,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'flex-end',
    },
    label: {
        fontSize: 14,
        fontWeight: '700',
        color: '#2A3327',
        marginBottom: 7,
    },
    input: {
        borderWidth: 1,
        borderColor: '#DCE4D3',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 11,
        fontSize: 15,
        backgroundColor: '#F8FAF5',
        color: appTheme.colors.dark,
        minHeight: 48,
    },
    textArea: {
        minHeight: 90,
        textAlignVertical: 'top',
        paddingVertical: 12,
    },
    reasonWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    reasonChip: {
        backgroundColor: '#F8FAF5',
        borderWidth: 1,
        borderColor: '#DCE4D3',
        paddingHorizontal: 13,
        paddingVertical: 8,
        borderRadius: 18,
    },
    reasonChipActive: {
        backgroundColor: appTheme.colors.primary,
        borderColor: appTheme.colors.primary,
    },
    reasonChipText: {
        color: '#2A3327',
        fontSize: 13.5,
        fontWeight: '600',
    },
    reasonChipTextActive: {
        color: appTheme.colors.white,
    },
    imageButton: {
        borderWidth: 1.5,
        borderColor: '#C9D6BF',
        borderStyle: 'dashed',
        borderRadius: 16,
        height: 144,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#F3F6F0',
        overflow: 'hidden',
    },
    imagePlaceholder: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    photoIconBadge: {
        width: 46,
        height: 46,
        borderRadius: 23,
        backgroundColor: '#E5EFE0',
        justifyContent: 'center',
        alignItems: 'center',
    },
    imageButtonText: {
        marginTop: 8,
        color: appTheme.colors.primary,
        fontWeight: '700',
        fontSize: 14,
    },
    selectedImage: {
        width: '100%',
        height: '100%',
        borderRadius: 14,
    },
    submitButton: {
        backgroundColor: appTheme.colors.primary,
        height: 48,
        borderRadius: 24,
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 10,
    },
    submitButtonDisabled: {
        opacity: 0.7,
    },
    submitButtonText: {
        color: appTheme.colors.white,
        fontSize: 15,
        fontWeight: '800',
        letterSpacing: 0.8,
    },
    imagePickerOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.45)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    imagePickerModal: {
        backgroundColor: appTheme.colors.white,
        borderRadius: 20,
        padding: 20,
        width: '82%',
        borderWidth: 1,
        borderColor: '#E6ECE0',
    },
    imagePickerTitle: {
        fontSize: 18,
        fontWeight: '700',
        textAlign: 'center',
        marginBottom: 16,
        color: appTheme.colors.dark,
    },
    imagePickerOption: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 14,
        borderRadius: 12,
        marginBottom: 10,
        backgroundColor: '#F3F6F0',
        borderWidth: 1,
        borderColor: '#E4ECDD',
    },
    imagePickerText: {
        marginLeft: 14,
        fontSize: 15,
        color: appTheme.colors.dark,
        fontWeight: '600',
    },
});

export default AddWasteModal;
