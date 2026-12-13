import { useState } from 'react';
import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { usersApi } from '../api/users.api';
import { useAuthStore } from '../store/auth.store';
import { extractError } from './error';

/**
 * Shared "change profile photo" flow: take a photo, pick one from the library,
 * or remove the current one. Uploads right away and updates the signed-in user.
 */
export function useAvatarChanger() {
  const { user, setUser } = useAuthStore();
  const [uploading, setUploading] = useState(false);

  const applyAvatar = (avatarUrl: string | null) => {
    const current = useAuthStore.getState().user;
    if (current) setUser({ ...current, avatarUrl });
  };

  const upload = async (uri: string) => {
    setUploading(true);
    try {
      const { data } = await usersApi.uploadAvatar(uri);
      applyAvatar(data.avatarUrl);
    } catch (e) {
      Alert.alert('Could not update photo', extractError(e, 'Please try again.'));
    } finally {
      setUploading(false);
    }
  };

  const pick = async (source: 'camera' | 'library') => {
    const opts: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7,
    };
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Camera access needed', 'Allow camera access in Settings, or choose a photo from your library.');
        return;
      }
    }
    const res = source === 'camera'
      ? await ImagePicker.launchCameraAsync(opts)
      : await ImagePicker.launchImageLibraryAsync(opts);
    if (!res.canceled && res.assets[0]) await upload(res.assets[0].uri);
  };

  const remove = async () => {
    setUploading(true);
    try {
      await usersApi.removeAvatar();
      applyAvatar(null);
    } catch (e) {
      Alert.alert('Could not remove photo', extractError(e, 'Please try again.'));
    } finally {
      setUploading(false);
    }
  };

  const changePhoto = () => {
    if (uploading) return;
    const buttons: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [
      { text: 'Take photo', onPress: () => pick('camera') },
      { text: 'Choose from library', onPress: () => pick('library') },
    ];
    if (user?.avatarUrl) {
      buttons.push({
        text: 'Remove photo', style: 'destructive',
        onPress: () => Alert.alert('Remove photo?', 'Your initials will be shown instead.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Remove', style: 'destructive', onPress: remove },
        ]),
      });
    }
    buttons.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert('Profile photo', 'Drivers and passengers see this photo.', buttons);
  };

  return { changePhoto, uploading };
}
