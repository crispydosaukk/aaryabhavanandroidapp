import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TouchableWithoutFeedback,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import appTheme from '../abTheme';

const TYPE_CONFIG = {
  danger: {
    icon: 'trash-can-outline',
    bg: '#FBECEB',
    color: '#B9382F',
  },
  error: {
    icon: 'alert-circle-outline',
    bg: '#FBECEB',
    color: '#B9382F',
  },
  warning: {
    icon: 'alert-outline',
    bg: '#FFF3E4',
    color: '#C76A15',
  },
  success: {
    icon: 'check-circle-outline',
    bg: '#EAF4E6',
    color: appTheme.colors.primary,
  },
  logout: {
    icon: 'logout',
    bg: '#FFF3E4',
    color: '#C76A15',
  },
  info: {
    icon: 'information-outline',
    bg: '#EAF4E6',
    color: appTheme.colors.primary,
  },
};

const CustomDialog = ({
  visible,
  type = 'info',
  icon,
  title,
  message,
  buttons = [],
  options = null,
  onClose,
}) => {
  const cfg = TYPE_CONFIG[type] || TYPE_CONFIG.info;
  const displayIcon = icon || cfg.icon;
  const resolvedButtons =
    buttons && buttons.length > 0
      ? buttons
      : [{ text: 'OK', style: 'primary', onPress: onClose }];

  return (
    <Modal
      visible={!!visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.backdrop}>
          <TouchableWithoutFeedback>
            <View style={styles.card}>
              <View style={styles.headerRow}>
                <View style={[styles.iconBadge, { backgroundColor: cfg.bg }]}>
                  <Icon name={displayIcon} size={20} color={cfg.color} />
                </View>
                {!!title && <Text style={styles.title}>{title}</Text>}
              </View>

              {!!message && <Text style={styles.message}>{message}</Text>}

              {Array.isArray(options) && options.length > 0 && (
                <View style={styles.optionsList}>
                  {options.map((opt, idx) => (
                    <TouchableOpacity
                      key={idx}
                      style={styles.optionItem}
                      activeOpacity={0.78}
                      onPress={() => {
                        onClose?.();
                        opt.onPress?.();
                      }}
                    >
                      <View
                        style={[
                          styles.optionIconWrap,
                          { backgroundColor: opt.bg || '#EAF3E6' },
                        ]}
                      >
                        <Icon
                          name={opt.icon || 'chevron-right'}
                          size={20}
                          color={opt.color || appTheme.colors.primary}
                        />
                      </View>
                      <View style={styles.optionTextWrap}>
                        <Text style={styles.optionTitle}>{opt.text}</Text>
                        {!!opt.subtitle && (
                          <Text style={styles.optionSubtitle}>{opt.subtitle}</Text>
                        )}
                      </View>
                      <Icon name="chevron-right" size={18} color="#9BA396" />
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              <View style={styles.footerDivider} />

              <View
                style={[
                  styles.buttonRow,
                  resolvedButtons.length === 1 && styles.singleButtonRow,
                ]}
              >
                {resolvedButtons.map((btn, idx) => {
                  const isCancel = btn.style === 'cancel';
                  const isDestructive = btn.style === 'destructive';

                  if (isCancel) {
                    return (
                      <TouchableOpacity
                        key={idx}
                        style={[styles.btn, styles.cancelBtn]}
                        activeOpacity={0.78}
                        onPress={() => {
                          if (btn.onPress) {
                            btn.onPress();
                          } else {
                            onClose?.();
                          }
                        }}
                      >
                        <Text style={styles.cancelBtnText}>{btn.text}</Text>
                      </TouchableOpacity>
                    );
                  }

                  if (isDestructive) {
                    return (
                      <TouchableOpacity
                        key={idx}
                        style={[styles.btn, styles.destructiveBtn]}
                        activeOpacity={0.82}
                        onPress={() => {
                          onClose?.();
                          btn.onPress?.();
                        }}
                      >
                        <Text style={styles.destructiveBtnText}>{btn.text}</Text>
                      </TouchableOpacity>
                    );
                  }

                  return (
                    <TouchableOpacity
                      key={idx}
                      style={[
                        styles.btn,
                        styles.primaryBtn,
                        resolvedButtons.length === 1 && { flex: 0, minWidth: 140 },
                      ]}
                      activeOpacity={0.84}
                      onPress={() => {
                        onClose?.();
                        btn.onPress?.();
                      }}
                    >
                      <Text style={styles.primaryBtnText}>{btn.text}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 26, 18, 0.36)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  card: {
    width: '100%',
    maxWidth: 344,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    borderWidth: 1,
    borderColor: '#E6ECE0',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  iconBadge: {
    width: 38,
    height: 38,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  title: {
    flex: 1,
    fontSize: 17.5,
    fontWeight: '700',
    color: '#1D261B',
  },
  message: {
    fontSize: 14.5,
    lineHeight: 21,
    color: '#5A6456',
    marginBottom: 16,
  },
  optionsList: {
    width: '100%',
    marginBottom: 14,
    gap: 8,
  },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7F9F4',
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#E5EBD9',
  },
  optionIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  optionTextWrap: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#1D261B',
  },
  optionSubtitle: {
    fontSize: 12,
    color: '#6E7869',
    marginTop: 1,
  },
  footerDivider: {
    height: 1,
    backgroundColor: '#F0F3EB',
    marginBottom: 12,
  },
  buttonRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
  },
  singleButtonRow: {
    justifyContent: 'flex-end',
  },
  btn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelBtn: {
    backgroundColor: '#F4F6F1',
    borderWidth: 1,
    borderColor: '#DFE5D8',
  },
  cancelBtnText: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#4E5849',
  },
  destructiveBtn: {
    backgroundColor: '#FBECEB',
    borderWidth: 1,
    borderColor: '#F1C6C3',
  },
  destructiveBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#B9382F',
  },
  primaryBtn: {
    backgroundColor: appTheme.colors.primary,
  },
  primaryBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

export default CustomDialog;
