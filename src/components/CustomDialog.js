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
    halo: '#FDF3F2',
    bg: '#FBE5E3',
    color: '#C23930',
  },
  error: {
    icon: 'alert-circle-outline',
    halo: '#FDF3F2',
    bg: '#FBE5E3',
    color: '#C23930',
  },
  warning: {
    icon: 'alert-outline',
    halo: '#FFF8EE',
    bg: '#FFEDD5',
    color: '#D47218',
  },
  success: {
    icon: 'check-circle-outline',
    halo: '#F2F8EE',
    bg: '#E3F2DC',
    color: appTheme.colors.primary,
  },
  logout: {
    icon: 'logout',
    halo: '#FFF8EE',
    bg: '#FFEDD5',
    color: '#D47218',
  },
  info: {
    icon: 'information-outline',
    halo: '#F2F8EE',
    bg: '#E3F2DC',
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
  const hasOptions = Array.isArray(options) && options.length > 0;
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
              {hasOptions ? (
                <View style={styles.headerRow}>
                  <View style={[styles.iconHaloSmall, { backgroundColor: cfg.halo }]}>
                    <View style={[styles.iconBadgeSmall, { backgroundColor: cfg.bg }]}>
                      <Icon name={displayIcon} size={20} color={cfg.color} />
                    </View>
                  </View>
                  <View style={styles.headerTextCol}>
                    {!!title && <Text style={styles.titleLeft}>{title}</Text>}
                    {!!message && <Text style={styles.messageLeft}>{message}</Text>}
                  </View>
                </View>
              ) : (
                <View style={styles.heroWrap}>
                  <View style={[styles.iconHalo, { backgroundColor: cfg.halo }]}>
                    <View style={[styles.iconBadge, { backgroundColor: cfg.bg }]}>
                      <Icon name={displayIcon} size={26} color={cfg.color} />
                    </View>
                  </View>
                  {!!title && <Text style={styles.title}>{title}</Text>}
                  {!!message && <Text style={styles.message}>{message}</Text>}
                </View>
              )}

              {hasOptions && (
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
                        resolvedButtons.length === 1 && styles.singlePrimaryBtn,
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
    backgroundColor: 'rgba(18, 25, 16, 0.44)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  card: {
    width: '100%',
    maxWidth: 336,
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 20,
    borderWidth: 1,
    borderColor: '#E8EFE2',
    elevation: 6,
    shadowColor: '#1B2817',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 18,
  },
  heroWrap: {
    alignItems: 'center',
    marginBottom: 18,
  },
  iconHalo: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  iconBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1D261B',
    textAlign: 'center',
    letterSpacing: 0.1,
    marginBottom: 6,
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    color: '#5F6A5B',
    textAlign: 'center',
    paddingHorizontal: 4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  iconHaloSmall: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  iconBadgeSmall: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTextCol: {
    flex: 1,
  },
  titleLeft: {
    fontSize: 17,
    fontWeight: '800',
    color: '#1D261B',
  },
  messageLeft: {
    fontSize: 13.5,
    lineHeight: 19,
    color: '#5F6A5B',
    marginTop: 2,
  },
  optionsList: {
    width: '100%',
    marginBottom: 16,
    gap: 8,
  },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7FAF4',
    borderRadius: 15,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#E5ECD9',
  },
  optionIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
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
  buttonRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
  },
  singleButtonRow: {
    justifyContent: 'center',
  },
  btn: {
    flex: 1,
    height: 45,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  singlePrimaryBtn: {
    flex: 0,
    minWidth: 160,
    paddingHorizontal: 28,
  },
  cancelBtn: {
    backgroundColor: '#F4F6F1',
    borderWidth: 1,
    borderColor: '#E0E6DA',
  },
  cancelBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#515B4C',
  },
  destructiveBtn: {
    backgroundColor: '#FCECEA',
    borderWidth: 1,
    borderColor: '#F5C7C4',
  },
  destructiveBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#C23930',
  },
  primaryBtn: {
    backgroundColor: appTheme.colors.primary,
  },
  primaryBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
});

export default CustomDialog;
