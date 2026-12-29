import React, { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronDown, Search, X, Check } from 'lucide-react-native';
import { type AfricanCountry } from '@/config/africanCountries';
import { useActiveCountries } from '@/hooks/useActiveCountries';
import { colors } from '@/theme/colors';
import { FieldLabel, fieldBox } from '@/components/ui';
import { useTone } from '@/components/layout';
import { useT } from '@/i18n';
import { filterByPrefix } from '@/services/geo';
import { countryFullName } from '@/utils/countryName';

type Props = {
  label?: string;
  /** ISO code du pays sélectionné, ex: 'CD' */
  value: string;
  onSelect: (country: AfricanCountry) => void;
};

export function CountryPicker({ label, value, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const t = useT();
  const tone = useTone();
  const countries = useActiveCountries();
  const selected: AfricanCountry | undefined = countries.find((c) => c.code === value) ?? countries[0];

  const list = useMemo(() => filterByPrefix(countries, query, countries.length), [query, countries]);
  // Un seul pays actif : une recherche n'aurait aucun intérêt.
  const searchable = countries.length > 1;

  const choose = (c: AfricanCountry) => {
    onSelect(c);
    setOpen(false);
    setQuery('');
  };

  // Aucun pays ouvert ou lecture impossible : rien à afficher, ni erreur ni pays inventé.
  if (!selected) return null;
  const selectedName = countryFullName(selected.code, selected.name, t);

  // Un seul Visiodoc ouvert : pas de sélecteur inutile, simple affichage grisé en lecture seule,
  // avec le nom complet du pays (traduit), jamais un code ni le nom court.
  if (countries.length <= 1) {
    return (
      <View className="mb-4" testID="country-readonly">
        {label ? <FieldLabel>{label}</FieldLabel> : null}
        <View
          className="flex-row items-center px-4 py-3"
          style={[fieldBox, { opacity: 0.6 }]}
          accessible
          accessibilityState={{ disabled: true }}
          accessibilityLabel={`${label ? `${label} : ` : ''}${selectedName}`}
        >
          <Text className="text-xl mr-3">{selected.flag}</Text>
          <Text className="flex-1 text-base text-muted font-sans-medium" testID="country-readonly-name">
            {selectedName}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View className="mb-4">
      {label ? <FieldLabel>{label}</FieldLabel> : null}
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t('Pays : {name}. Appuyez pour changer.', { name: selectedName })}
        className="flex-row items-center px-4 py-3"
        style={fieldBox}
      >
        <Text className="text-xl mr-3">{selected.flag}</Text>
        <Text className="flex-1 text-base text-ink font-sans-medium" testID="country-selector-name">
          {selectedName}
        </Text>
        <ChevronDown color={colors.muted} size={20} />
      </Pressable>

      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setOpen(false)}
      >
        <SafeAreaView className="flex-1 bg-bg" edges={['top', 'bottom']}>
          {/* Header */}
          <View className="flex-row items-center justify-between px-5 pt-2 pb-3">
            <Text className="font-sans-extrabold text-2xl text-ink">{t('Choisir un pays')}</Text>
            <Pressable onPress={() => setOpen(false)} hitSlop={10} className="p-1">
              <X color={colors.ink} size={24} />
            </Pressable>
          </View>

          {/* Recherche */}
          {searchable ? (
          <View className="px-5 pb-2">
            <View
              className="flex-row items-center px-4"
              style={fieldBox}
            >
              <Search color={colors.muted} size={18} />
              <TextInput
                placeholder={t('Rechercher un pays…')}
                placeholderTextColor={colors.muted}
                value={query}
                onChangeText={setQuery}
                autoCorrect={false}
                className="flex-1 ml-2 py-3 text-base text-ink"
                style={{ fontFamily: 'Mulish_400Regular' }}
              />
            </View>
          </View>
          ) : null}

          <FlatList
            data={list}
            keyExtractor={(c) => c.code}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}
            ListEmptyComponent={
              <Text className="text-center font-sans text-muted mt-10">{t('Aucun pays trouvé.')}</Text>
            }
            renderItem={({ item }) => {
              const active = item.code === selected.code;
              return (
                <Pressable
                  onPress={() => choose(item)}
                  className="flex-row items-center py-3.5 border-b border-line"
                >
                  <Text className="text-2xl mr-3">{item.flag}</Text>
                  <Text className="flex-1 text-base text-ink font-sans-medium">{item.name}</Text>
                  <Text className="font-sans text-sm text-muted mr-3">{item.dialCode}</Text>
                  {active ? <Check color={tone.main} size={20} strokeWidth={3} /> : null}
                </Pressable>
              );
            }}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}
