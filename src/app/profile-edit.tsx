import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text as RNText, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { ErrorText } from '@/components/ui/ErrorText';
import { SheetScreen } from '@/components/ui/SheetScreen';
import { TextInput } from '@/components/ui/TextInput';
import { useProfile, useUpdateProfile } from '@/hooks/useProfile';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { useTheme } from '@/theme/useTheme';
import { useRouter } from '@/lib/navigation';

/**
 * Profil düzenleme modal'ı. full_name editable (dashboard greeting + ProfileCard kullanır).
 * Email read-only (brief: e-posta değişikliği yok), avatar initial read-only (upload yok).
 */
export default function ProfileEditScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();

  const { data: profile } = useProfile();
  const updateProfile = useUpdateProfile();
  const isOnline = useNetworkStore((s) => s.isOnline);

  const [name, setName] = useState(profile?.fullName ?? '');
  const [error, setError] = useState('');

  /**
   * Profil yükleme yarışı: `name` ilk render'daki değerle başlatılıyor. Query o an henüz
   * yüklenmemişse (soğuk açılış / cache boş) form BOŞ kalıyor, sonradan gelen isim state'e
   * aktarılmıyordu → kullanıcı farkında olmadan ismini silerek kaydedebiliyordu.
   *
   * Çözüm: profil İLK KEZ geldiğinde formu bir kez doldur. `hydratedRef` sayesinde
   * arka plan refetch'leri kullanıcının yazdığını EZMEZ.
   */
  const hydratedRef = useRef(false);
  useEffect(() => {
    if (hydratedRef.current) return;
    if (profile === undefined) return; // henüz yüklenmedi
    hydratedRef.current = true;
    setName(profile?.fullName ?? '');
  }, [profile]);

  const email = profile?.email ?? '';
  const initial = (name.trim()[0] ?? email.trim()[0] ?? 'F').toUpperCase();

  const onSave = async () => {
    setError('');

    // Çevrimdışı: 'online' networkMode ile mutation paused olur (resolve etmez) → await etme,
    // fire-and-forget ile kuyruğa düşür, modal hemen kapansın.
    if (!isOnline) {
      updateProfile.mutate({ fullName: name.trim() });
      router.back();
      return;
    }

    try {
      await updateProfile.mutateAsync({ fullName: name.trim() });
      router.back();
    } catch {
      setError(t('errors.profile.updateFailed'));
    }
  };

  return (
    <SheetScreen
      title={t('profileEdit.title')}
      footer={<Button label={t('profileEdit.save')} loading={updateProfile.isPending} onPress={onSave} />}
    >
      <View style={styles.avatarWrap}>
        <View
          style={[styles.avatar, { backgroundColor: colors.hero }]}
          accessible
          accessibilityRole="image"
          accessibilityLabel={name.trim() || email}
        >
          <RNText allowFontScaling={false} style={[styles.avatarText, { color: colors.accent }]}>
            {initial}
          </RNText>
        </View>
      </View>

      <TextInput
        label={t('profileEdit.emailLabel')}
        value={email}
        editable={false}
        hint={t('profileEdit.emailHelper')}
      />

      <TextInput
        label={t('profileEdit.nameLabel')}
        placeholder={t('profileEdit.namePlaceholder')}
        value={name}
        onChangeText={setName}
        maxLength={60}
        autoCapitalize="words"
        returnKeyType="done"
        onSubmitEditing={onSave}
      />

      {error ? <ErrorText style={styles.error}>{error}</ErrorText> : null}
    </SheetScreen>
  );
}

const styles = StyleSheet.create({
  avatarWrap: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 38,
    lineHeight: 44,
  },
  error: {
    textAlign: 'center',
  },
});
