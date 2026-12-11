// components/WasteItemCard.js
import React from 'react';
import {
    View,
    Text,
    StyleSheet,
    Image,
    TouchableOpacity,
} from 'react-native';
import { Calendar, Package, PoundSterling, AlertTriangle } from 'lucide-react-native';
import appTheme from '../abTheme';


const WasteItemCard = ({ item, onPress }) => {
    const safeParseFloat = (value) => {
        const num = parseFloat(value);
        return isNaN(num) ? 0 : num;
    };
    const formatCurrency = (value) => {
        const num = safeParseFloat(value);
        return num.toFixed(2);
    };

    const formatQuantity = (value) => {
        const num = safeParseFloat(value);
        return num % 1 === 0 ? num.toString() : num.toFixed(2);
    };
    const formatDate = (dateInput) => {
        try {
          // Handle Firestore Timestamp object
          if (dateInput && typeof dateInput === 'object' && 'toDate' in dateInput) {
            const date = dateInput.toDate();
            return formatDateOutput(date);
          }
          
          // Handle Firestore timestamp format {_seconds, _nanoseconds}
          if (dateInput && typeof dateInput === 'object' && '_seconds' in dateInput) {
            const date = new Date(dateInput._seconds * 1000);
            return formatDateOutput(date);
          }
          
          // Handle ISO string format
          if (typeof dateInput === 'string') {
            // Check if it's already a valid date string
            const date = new Date(dateInput);
            if (!isNaN(date.getTime())) {
              return formatDateOutput(date);
            }
          }
          
          // Fallback for invalid dates
          return 'Unknown date';
        } catch (error) {
          console.error('Error formatting date:', error);
          return 'Invalid date';
        }
      };
      
      const formatDateOutput = (date) => {
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
      
        if (date.toDateString() === today.toDateString()) {
          return `Today, ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        } else if (date.toDateString() === yesterday.toDateString()) {
          return `Yesterday, ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        } else {
          return date.toLocaleDateString([], { 
            month: 'short', 
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
          });
        }
      };

    const getReasonStyle = (reason) => {
        switch (reason) {
            case 'Overproduction':
                return { color: '#C66912', bg: '#FFF4E6' };
            case 'Quality Issues':
                return { color: '#C53929', bg: '#FDECEC' };
            case 'Expiration':
                return { color: '#B4690E', bg: '#FFF7E0' };
            case 'Customer Cancellation':
                return { color: '#7B3FA0', bg: '#F5ECFA' };
            case 'Storage Issues':
                return { color: '#455A64', bg: '#ECEFF1' };
            case 'Preparation Error':
                return { color: '#6D4C41', bg: '#F3ECE9' };
            default:
                return { color: appTheme.colors.primary, bg: '#ECF4E8' };
        }
    };

    const reasonTheme = getReasonStyle(item.reason);
    const typeLabel = item.itemType === 'inventory'
        ? 'INV'
        : item.itemType === 'ingredient'
        ? 'ING'
        : item.itemType
        ? 'CUSTOM'
        : null;

    const CardWrapper = onPress ? TouchableOpacity : View;
    const cardWrapperProps = onPress
        ? { style: styles.card, onPress, activeOpacity: 0.78 }
        : { style: styles.card };

    return (
        <CardWrapper {...cardWrapperProps}>
            <View style={styles.topRow}>
                {item.imageUrl ? (
                    <Image source={{ uri: item.imageUrl }} style={styles.itemImage} />
                ) : (
                    <View style={styles.iconBox}>
                        <Package size={20} color={appTheme.colors.primary} />
                    </View>
                )}

                <View style={styles.middleCol}>
                    <View style={styles.titleRow}>
                        <Text style={styles.itemName} numberOfLines={1}>
                            {item.itemName}
                        </Text>
                        {!!typeLabel && (
                            <View style={styles.typePill}>
                                <Text style={styles.typeText}>{typeLabel}</Text>
                            </View>
                        )}
                    </View>

                    <View style={styles.metaRow}>
                        <Text style={styles.quantity}>
                            {formatQuantity(item.wastedQuantity)} {item.unit || 'pcs'}
                        </Text>
                        {!!item.reason && (
                            <View style={[styles.reasonPill, { backgroundColor: reasonTheme.bg }]}>
                                <AlertTriangle size={12} color={reasonTheme.color} />
                                <Text style={[styles.reasonText, { color: reasonTheme.color }]} numberOfLines={1}>
                                    {item.reason}
                                </Text>
                            </View>
                        )}
                    </View>
                </View>

                <View style={styles.valueCol}>
                    <Text style={styles.valueAmount}>£{formatCurrency(item.estimatedValue)}</Text>
                </View>
            </View>

            {!!item.description && (
                <Text style={styles.description} numberOfLines={2}>
                    {item.description}
                </Text>
            )}

            <View style={styles.cardFooter}>
                <View style={styles.dateContainer}>
                    <Calendar size={13} color="#6D7768" />
                    <Text style={styles.date}>{formatDate(item.createdAt)}</Text>
                </View>
                <Text style={styles.loggedLabel}>Recorded</Text>
            </View>
        </CardWrapper>
    );
};

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        marginHorizontal: 16,
        marginVertical: 6,
        padding: 15,
        borderWidth: 1,
        borderColor: '#E7ECDF',
    },
    topRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    itemImage: {
        width: 50,
        height: 50,
        borderRadius: 12,
        backgroundColor: '#F2F4EE',
        marginRight: 12,
    },
    iconBox: {
        width: 48,
        height: 48,
        borderRadius: 12,
        backgroundColor: '#EFF5EB',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    middleCol: {
        flex: 1,
        marginRight: 10,
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 5,
    },
    itemName: {
        fontSize: 16,
        fontWeight: '700',
        color: '#1D261B',
        flexShrink: 1,
        marginRight: 8,
    },
    typePill: {
        backgroundColor: '#EEF5EA',
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 6,
    },
    typeText: {
        fontSize: 10.5,
        fontWeight: '700',
        color: appTheme.colors.primary,
        letterSpacing: 0.3,
    },
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 6,
    },
    quantity: {
        fontSize: 13.5,
        color: '#4F5C4B',
        fontWeight: '600',
    },
    reasonPill: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 8,
        gap: 4,
    },
    reasonText: {
        fontSize: 11.5,
        fontWeight: '700',
    },
    valueCol: {
        alignItems: 'flex-end',
        justifyContent: 'center',
    },
    valueAmount: {
        fontSize: 16,
        fontWeight: '800',
        color: '#C53929',
    },
    description: {
        marginTop: 10,
        fontSize: 13,
        color: '#636E5E',
        lineHeight: 18,
        backgroundColor: '#F7F9F4',
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 10,
    },
    cardFooter: {
        marginTop: 11,
        paddingTop: 9,
        borderTopWidth: 1,
        borderTopColor: '#F0F3EB',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    dateContainer: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    date: {
        fontSize: 12,
        color: '#6D7768',
        marginLeft: 5,
        fontWeight: '500',
    },
    loggedLabel: {
        fontSize: 11.5,
        color: '#939D8E',
        fontWeight: '600',
    },
});

export default WasteItemCard;