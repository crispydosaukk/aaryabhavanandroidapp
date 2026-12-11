// components/SearchableDropdown.js
import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import appTheme from '../abTheme';

const SearchableDropdown = ({
  items = [],
  onItemSelect,
  placeholder = 'Search items...',
  loading = false,
  value = '',
  onChangeText,
  maxHeight = 200,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchText, setSearchText] = useState(value);
  const [isSearching, setIsSearching] = useState(false);
  const [filteredItems, setFilteredItems] = useState([]);
  const inputRef = useRef(null);

  useEffect(() => {
    setSearchText(value);
    if (!value) {
      setIsSearching(false);
    }
  }, [value]);

  useEffect(() => {
    if (!isSearching || searchText.trim().length === 0) {
      setFilteredItems(items.slice(0, 30));
    } else {
      const q = searchText.trim().toLowerCase();
      const filtered = items.filter(item =>
        (item.title || '').toLowerCase().includes(q)
      );
      setFilteredItems(filtered.slice(0, 30));
    }
  }, [searchText, isSearching, items]);

  const handleTextChange = (text) => {
    setSearchText(text);
    setIsSearching(text.trim().length > 0);
    if (onChangeText) {
      onChangeText(text);
    }
    if (!isOpen && text.length > 0) {
      setIsOpen(true);
    }
  };

  const handleItemSelect = (item) => {
    setSearchText(item.title);
    setIsSearching(false);
    setIsOpen(false);
    if (onItemSelect) {
      onItemSelect(item);
    }
    inputRef.current?.blur();
  };

  const handleClear = () => {
    setSearchText('');
    setIsSearching(false);
    setIsOpen(true);
    if (onChangeText) {
      onChangeText('');
    }
    inputRef.current?.focus();
  };

  const toggleDropdown = () => {
    const nextOpen = !isOpen;
    setIsSearching(false);
    setIsOpen(nextOpen);
  };

  const renderItem = ({ item }) => {
    const isSelected = value && item.title === value;
    return (
      <TouchableOpacity
        style={[styles.dropdownItem, isSelected && styles.dropdownItemSelected]}
        onPress={() => handleItemSelect(item)}
      >
        <View style={styles.itemContent}>
          <Text style={[styles.itemTitle, isSelected && styles.itemTitleSelected]}>
            {item.title}
          </Text>
          <View style={styles.itemDetails}>
            {!!item.units && <Text style={styles.itemUnit}>{item.units}</Text>}
            <Text style={styles.itemPrice}>£{item.sellingPrice}</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.inputContainer}>
        <TextInput
          ref={inputRef}
          style={styles.input}
          placeholder={placeholder}
          placeholderTextColor="#9AA295"
          value={searchText}
          onChangeText={handleTextChange}
          onFocus={() => {
            setIsSearching(false);
            setIsOpen(true);
          }}
        />
        {searchText?.length > 0 && (
          <TouchableOpacity
            style={styles.clearButton}
            onPress={handleClear}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
          >
            <MaterialIcons name="close" size={18} color="#8D9687" />
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.dropdownButton} onPress={toggleDropdown}>
          {loading ? (
            <ActivityIndicator size="small" color={appTheme.colors.primary} />
          ) : (
            <MaterialIcons
              name={isOpen ? 'keyboard-arrow-up' : 'keyboard-arrow-down'}
              size={22}
              color={appTheme.colors.primary}
            />
          )}
        </TouchableOpacity>
      </View>

      {isOpen && (
        <View style={[styles.dropdown, { maxHeight }]}>
          {filteredItems.length === 0 ? (
            <View style={styles.emptyState}>
              {loading ? (
                <ActivityIndicator size="small" color={appTheme.colors.primary} />
              ) : (
                <MaterialIcons name="search" size={24} color={appTheme.colors.primary} />
              )}
              <Text style={styles.emptyText}>
                {loading
                  ? 'Loading items...'
                  : searchText.length > 0
                  ? 'No items found'
                  : 'Start typing to search'}
              </Text>
              {searchText.length > 0 && (
                <Text style={styles.emptySubtext}>
                  You can still use "{searchText}" as a custom item
                </Text>
              )}
            </View>
          ) : (
            <ScrollView
              style={[styles.list, { maxHeight }]}
              showsVerticalScrollIndicator={true}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
            >
              {filteredItems.map((item, idx) => (
                <View key={`${item.type || item.collection || 'item'}-${item.id || item.refId || idx}`}>
                  {renderItem({ item })}
                </View>
              ))}
            </ScrollView>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#DCE4D3',
    borderRadius: 12,
    backgroundColor: '#F8FAF5',
    minHeight: 48,
    paddingLeft: 6,
  },
  input: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 10,
    fontSize: 15,
    color: appTheme.colors.dark,
  },
  dropdownButton: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearButton: {
    paddingHorizontal: 6,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chevron: {
    transform: [{ rotate: '0deg' }],
  },
  chevronUp: {
    transform: [{ rotate: '180deg' }],
  },
  dropdown: {
    marginTop: 6,
    backgroundColor: appTheme.colors.white,
    borderWidth: 1,
    borderColor: '#DCE5D3',
    borderRadius: 12,
    overflow: 'hidden',
  },
  list: {
    flexGrow: 0,
  },
  dropdownItem: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#f5f5f5',
  },
  dropdownItemSelected: {
    backgroundColor: '#F2F8EE',
  },
  itemTitleSelected: {
    fontWeight: '700',
    color: appTheme.colors.primary,
  },
  itemContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemTitle: {
    fontSize: 16,
    color: appTheme.colors.dark,
    flex: 1,
  },
  itemDetails: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  itemUnit: {
    fontSize: 12,
    color: appTheme.colors.primary,
    marginRight: appTheme.spacing.xs,
    backgroundColor: appTheme.colors.pastelGreen,
    paddingHorizontal: appTheme.spacing.xs,
    paddingVertical: 2,
    borderRadius: 4,
  },
  itemPrice: {
    fontSize: 14,
    color: appTheme.colors.secondary,
    fontWeight: '600',
  },
  emptyState: {
    padding: appTheme.spacing.lg,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: appTheme.colors.dark,
    textAlign: 'center',
    marginTop: appTheme.spacing.xs,
  },
  emptySubtext: {
    fontSize: 12,
    color: appTheme.colors.primary,
    textAlign: 'center',
    marginTop: appTheme.spacing.xs,
  },
});

export default SearchableDropdown;
