import React, { useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radii, spacing } from '../constants/theme';
import { useFinance } from '../context/FinanceContext';
import type { Transaction } from '../types/finance';
import { buildQueryReply, parseFinanceMessage } from '../utils/chatParser';
import { formatINR } from '../utils/currency';
import { formatDateHeader } from '../utils/date';
import { generateId } from '../utils/id';

interface ChatLoggerModalProps {
  visible: boolean;
  onClose: () => void;
  onEditTransaction: (tx: Transaction) => void;
}

interface ChatItem {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  loggedTx?: Transaction;
  undone?: boolean;
  isError?: boolean;
}

const QUICK_PROMPTS = [
  'i spent 30 rupees on chips',
  'chai 20 cash',
  'auto 45 cash',
  'got 500 cashback in wallet 1',
  'cash balance',
];

export function ChatLoggerModal({
  visible,
  onClose,
  onEditTransaction,
}: ChatLoggerModalProps) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const {
    state,
    palette,
    branding,
    balances,
    addTransaction,
    deleteTransaction,
  } = useFinance();

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatItem[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: 'Hi! Tell me what you spent, received, or moved — e.g. "i spent 30 rupees on chips" or "chai 20 cash" — and I will log it automatically.',
    },
  ]);

  const accountMap = useMemo(
    () => new Map(state.accounts.map((a) => [a.id, a])),
    [state.accounts]
  );
  const categoryMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories]
  );

  const appendMessages = (next: ChatItem[]) => {
    setMessages((prev) => [...prev, ...next].slice(-30));
  };

  const handleSend = (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text) return;
    if (!overrideText) setInput('');

    const userMsg: ChatItem = {
      id: generateId('usr'),
      sender: 'user',
      text,
    };

    const parsed = parseFinanceMessage(text, state.accounts, state.categories);

    if (parsed.kind === 'error') {
      appendMessages([
        userMsg,
        {
          id: generateId('bot'),
          sender: 'bot',
          text: parsed.message,
          isError: true,
        },
      ]);
      return;
    }

    if (parsed.kind === 'query') {
      const reply = buildQueryReply(
        parsed.queryType,
        state.accounts,
        balances,
        state.transactions,
        parsed.accountId
      );
      appendMessages([
        userMsg,
        {
          id: generateId('bot'),
          sender: 'bot',
          text: reply,
        },
      ]);
      return;
    }

    const created = addTransaction({
      type: parsed.type,
      amountPaise: parsed.amountPaise,
      dateISO: parsed.dateISO,
      accountId: parsed.accountId,
      toAccountId: parsed.toAccountId,
      categoryId: parsed.categoryId,
      note: parsed.note,
    });

    const accName = accountMap.get(created.accountId)?.name ?? 'Account';
    const toName = created.toAccountId
      ? accountMap.get(created.toAccountId)?.name ?? 'Account'
      : '';
    const catName = created.categoryId
      ? categoryMap.get(created.categoryId)?.name ?? 'Uncategorized'
      : 'Transfer';

    const summary =
      created.type === 'transfer'
        ? `Logged Transfer · ${formatINR(created.amountPaise)}\n${accName} → ${toName} · ${formatDateHeader(created.dateISO)}`
        : `Logged ${created.type === 'income' ? 'Income' : 'Expense'} · ${formatINR(created.amountPaise)}\n${created.note} · ${catName} · ${accName} · ${formatDateHeader(created.dateISO)}`;

    appendMessages([
      userMsg,
      {
        id: generateId('bot'),
        sender: 'bot',
        text: summary,
        loggedTx: created,
      },
    ]);
  };

  const handleUndo = (msgId: string, txId: string) => {
    deleteTransaction(txId);
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, undone: true } : m))
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.backdrop}
      >
        <Pressable style={styles.scrim} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              paddingBottom: Math.max(insets.bottom, spacing.lg),
            },
          ]}
        >
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={[styles.botIcon, { backgroundColor: palette.primarySoft }]}>
                <Ionicons name="chatbubbles" size={18} color={palette.primaryText} />
              </View>
              <View>
                <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
                  {branding.appName} Chat Log
                </Text>
                <Text style={[styles.headerSub, { color: palette.textMuted }]}>
                  Offline instant auto-logging
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: palette.surfaceAlt }]}
            >
              <Ionicons name="close" size={20} color={palette.textPrimary} />
            </Pressable>
          </View>

          <ScrollView
            ref={scrollRef}
            style={styles.thread}
            contentContainerStyle={styles.threadContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
          >
            {messages.map((msg) => {
              const isUser = msg.sender === 'user';
              return (
                <View
                  key={msg.id}
                  style={[
                    styles.bubble,
                    isUser
                      ? [styles.userBubble, { backgroundColor: palette.primary }]
                      : [
                          styles.botBubble,
                          {
                            backgroundColor: msg.isError
                              ? palette.dangerSoft
                              : palette.surfaceAlt,
                            borderColor: msg.isError ? palette.danger : palette.border,
                          },
                        ],
                  ]}
                >
                  <Text
                    style={[
                      styles.bubbleText,
                      {
                        color: isUser
                          ? palette.onPrimary
                          : msg.isError
                            ? palette.danger
                            : palette.textPrimary,
                        textDecorationLine: msg.undone ? 'line-through' : 'none',
                        opacity: msg.undone ? 0.65 : 1,
                      },
                    ]}
                  >
                    {msg.text}
                  </Text>

                  {msg.loggedTx && !msg.undone && (
                    <View style={styles.bubbleActions}>
                      <Pressable
                        onPress={() => {
                          onClose();
                          onEditTransaction(msg.loggedTx!);
                        }}
                        style={[
                          styles.miniBtn,
                          { backgroundColor: palette.surface, borderColor: palette.border },
                        ]}
                      >
                        <Text style={[styles.miniBtnText, { color: palette.primaryText }]}>
                          Edit
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => handleUndo(msg.id, msg.loggedTx!.id)}
                        style={[
                          styles.miniBtn,
                          { backgroundColor: palette.dangerSoft, borderColor: palette.danger },
                        ]}
                      >
                        <Text style={[styles.miniBtnText, { color: palette.danger }]}>
                          Undo
                        </Text>
                      </Pressable>
                    </View>
                  )}

                  {msg.undone && (
                    <Text style={[styles.undoneLabel, { color: palette.textMuted }]}>
                      Removed from records
                    </Text>
                  )}
                </View>
              );
            })}
          </ScrollView>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.promptsScroll}
            contentContainerStyle={styles.promptsRow}
            keyboardShouldPersistTaps="handled"
          >
            {QUICK_PROMPTS.map((prompt) => (
              <Pressable
                key={prompt}
                onPress={() => handleSend(prompt)}
                style={[
                  styles.promptChip,
                  { backgroundColor: palette.surfaceAlt, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.promptText, { color: palette.primaryText }]}>
                  {prompt}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <View
            style={[
              styles.composerRow,
              { backgroundColor: palette.bg, borderColor: palette.border },
            ]}
          >
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder='e.g. "i spent 30 rupees on chips"'
              placeholderTextColor={palette.textMuted}
              returnKeyType="send"
              onSubmitEditing={() => handleSend()}
              style={[styles.composerInput, { color: palette.textPrimary }]}
            />
            <Pressable
              onPress={() => handleSend()}
              style={[styles.sendBtn, { backgroundColor: palette.primary }]}
            >
              <Ionicons name="arrow-up" size={20} color={palette.onPrimary} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    width: '100%',
  },
  scrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    height: '82%',
    overflow: 'hidden',
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderTopWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  botIcon: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  headerSub: {
    fontSize: 11,
    fontWeight: '600',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thread: {
    flex: 1,
    width: '100%',
  },
  threadContent: {
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  bubble: {
    maxWidth: '88%',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.lg,
    gap: spacing.xs,
  },
  userBubble: {
    alignSelf: 'flex-end',
    borderBottomRightRadius: 4,
  },
  botBubble: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderBottomLeftRadius: 4,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  bubbleActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: 4,
  },
  miniBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  miniBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  undoneLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  promptsScroll: {
    flexGrow: 0,
  },
  promptsRow: {
    gap: spacing.xs,
    paddingVertical: 2,
  },
  promptChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  promptText: {
    fontSize: 12,
    fontWeight: '700',
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radii.full,
    paddingLeft: spacing.md,
    paddingRight: 5,
    height: 48,
    gap: spacing.sm,
  },
  composerInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
