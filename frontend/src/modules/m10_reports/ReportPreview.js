import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import ParentPage, { ParentCard } from '../../components/ParentPage';
import ActionButton from '../../components/ActionButton';
import ParentIcon from '../../components/ParentIcon';
import { colors, radius, spacing, textStyle } from '../../theme';
import { Caption, PageControls, Pages, stamp } from '../m09_dashboard/InsightControls';
import { renderPreview } from './reportCache';
import { REPORT_TEXT } from './reportText';

export function ReportNotice({ notice, language }) {
  if (!notice) return null;
  const t = REPORT_TEXT[language];
  return <Text accessibilityLiveRegion="polite" testID="pdf-export-status"
    style={[textStyle('label', language), { color: notice.error ? colors.error : colors.brand }]}>
    {notice.error ? t.errors[notice.error] || t.errors.RENDER : t.status[notice.outcome]}
  </Text>;
}

export function ReportHistory({ events, language }) {
  const t = REPORT_TEXT[language];
  return <ParentCard title={t.history} icon="time" language={language}>
    {!events.length && <Caption language={language}>{t.noHistory}</Caption>}
    <Pages language={language} items={events} render={(event, i) =>
      <View key={event.ref || event.at + '-' + i} style={styles.entry}>
        <Caption strong language={language}>{t.actions[event.action]} · {t.status[event.outcome]}</Caption>
        <Caption language={language}>{stamp(event.at, language)} · {t.days(event.days)}</Caption>
        {event.skipped > 0 && <Caption language={language}>{t.skipped(event.skipped)}</Caption>}
      </View>} />
  </ParentCard>;
}

function PreviewPage({ file, language, index, onReady }) {
  const t = REPORT_TEXT[language];
  const [image, setImage] = useState(null);
  const [zoom, setZoom] = useState(false);
  const [width, setWidth] = useState(0);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let visible = true;
    setImage(null);
    Promise.resolve().then(() => renderPreview(file.name, index)).then((data) => {
      if (visible) setImage({ uri: 'data:image/jpeg;base64,' + data });
    }).catch((err) => { if (visible) setImage({ error: err.code === 'MISSING' ? 'MISSING' : 'PREVIEW' }); });
    return () => { visible = false; };
  }, [file.name, index, retry]);
  if (image?.error) return <>
    <ReportNotice notice={image} language={language} />
    <ActionButton title={t.retry} variant="soft" language={language} onPress={() => setRetry(retry + 1)} />
  </>;
  if (!image) return <ActivityIndicator color={colors.brand} />;
  return <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
    <ScrollView horizontal scrollEnabled={zoom} nestedScrollEnabled>
      <Pressable accessibilityRole="button" accessibilityLabel={zoom ? t.fit : t.zoom} onPress={() => setZoom(!zoom)}>
        <Image source={image} resizeMode="contain" onLoad={onReady}
          onError={() => setImage({ error: 'PREVIEW' })}
          style={{ width: width * (zoom ? 2 : 1), aspectRatio: 595 / 842 }} />
      </Pressable>
    </ScrollView>
    <ActionButton title={zoom ? t.fit : t.zoom} variant="quiet" language={language} onPress={() => setZoom(!zoom)} />
  </View>;
}

export default function ReportPreview({ controller, language }) {
  const [index, setIndex] = useState(0);
  const [seen, setSeen] = useState(false);
  const { file, edit, busy, share, notice } = controller;
  const t = REPORT_TEXT[language];
  return <ParentPage title={t.preview} onBack={edit} language={language}>
    <ParentCard title={t.pdfReady(file.count)} icon="report" language={language}>
      <PreviewPage key={index} file={file} index={index} language={language} onReady={() => setSeen(true)} />
      <PageControls language={language} page={index} pages={file.count} onChange={setIndex} />
    </ParentCard>
    <ParentCard>
      <ReportNotice notice={notice} language={language} />
      <View style={[styles.actions, language === 'ur' && styles.reverse]}>
        {['save', 'whatsapp', 'email', 'print', 'share'].map((channel) =>
          <View key={channel} style={styles.action}>
            <ActionButton testID={'report-' + channel} title={t.actions[channel]}
              variant={channel === 'save' ? 'brand' : 'soft'} language={language}
              leading={channel === 'save' ? <ParentIcon name="download" color={colors.card} size={18} /> : null}
              disabled={!seen || !!busy} onPress={() => share(channel)} />
          </View>)}
      </View>
      <Caption language={language}>{t.printHint}</Caption>
      {Platform.OS === 'ios' && <Caption language={language}>{t.ios}</Caption>}
      <Caption language={language}>{t.privacy}</Caption>
      <ActionButton title={t.edit} language={language} disabled={!!busy} onPress={edit} variant="quiet" />
    </ParentCard>
    <ReportHistory events={controller.history} language={language} />
  </ParentPage>;
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  reverse: { flexDirection: 'row-reverse' },
  action: { flexBasis: 124, flexGrow: 1 },
  entry: { gap: spacing.xs, backgroundColor: colors.authSurface, padding: spacing.sm, borderRadius: radius.input },
});
