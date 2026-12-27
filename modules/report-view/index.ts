import { requireNativeView } from 'expo';
import type { ViewProps } from 'react-native';

/**
 * Shows a PDF. Two fingers or a double tap make it larger. The PDF and its pages stay in memory: no file of them exists.
 * `pdf` is the file in Base64.
 */
export const ReportView = requireNativeView<ViewProps & { pdf: string; onShown?: () => void; onFailed?: () => void }>('ReportView');
