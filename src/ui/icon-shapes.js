// Each icon has its own import. An import of the whole set puts thousands of icons in the app.
// This is JavaScript because the package ships its single icons as source that does not pass our type check.
import { ArrowLeftIcon } from 'phosphor-react-native/src/icons/ArrowLeft';
import { ArrowsClockwiseIcon } from 'phosphor-react-native/src/icons/ArrowsClockwise';
import { BabyIcon } from 'phosphor-react-native/src/icons/Baby';
import { BackspaceIcon } from 'phosphor-react-native/src/icons/Backspace';
import { CalendarBlankIcon } from 'phosphor-react-native/src/icons/CalendarBlank';
import { CaretDownIcon } from 'phosphor-react-native/src/icons/CaretDown';
import { CaretLeftIcon } from 'phosphor-react-native/src/icons/CaretLeft';
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight';
import { CaretUpIcon } from 'phosphor-react-native/src/icons/CaretUp';
import { CheckIcon } from 'phosphor-react-native/src/icons/Check';
import { CheckCircleIcon } from 'phosphor-react-native/src/icons/CheckCircle';
import { CheckSquareIcon } from 'phosphor-react-native/src/icons/CheckSquare';
import { CircleIcon } from 'phosphor-react-native/src/icons/Circle';
import { EyeIcon } from 'phosphor-react-native/src/icons/Eye';
import { EyeSlashIcon } from 'phosphor-react-native/src/icons/EyeSlash';
import { FileTextIcon } from 'phosphor-react-native/src/icons/FileText';
import { ListBulletsIcon } from 'phosphor-react-native/src/icons/ListBullets';
import { MagnifyingGlassIcon } from 'phosphor-react-native/src/icons/MagnifyingGlass';
import { PencilSimpleIcon } from 'phosphor-react-native/src/icons/PencilSimple';
import { ClipboardTextIcon } from 'phosphor-react-native/src/icons/ClipboardText';
import { PaperPlaneTiltIcon } from 'phosphor-react-native/src/icons/PaperPlaneTilt';
import { PlusIcon } from 'phosphor-react-native/src/icons/Plus';
import { RadioButtonIcon } from 'phosphor-react-native/src/icons/RadioButton';
import { SignOutIcon } from 'phosphor-react-native/src/icons/SignOut';
import { SquareIcon } from 'phosphor-react-native/src/icons/Square';
import { TestTubeIcon } from 'phosphor-react-native/src/icons/TestTube';
import { TrashIcon } from 'phosphor-react-native/src/icons/Trash';
import { WarningCircleIcon } from 'phosphor-react-native/src/icons/WarningCircle';
import { XIcon } from 'phosphor-react-native/src/icons/X';

export const shapes = {
  edit: PencilSimpleIcon,
  results: ClipboardTextIcon,
  report: FileTextIcon,
  back: ArrowLeftIcon,
  sync: ArrowsClockwiseIcon,
  backspace: BackspaceIcon,
  calendar: CalendarBlankIcon,
  down: CaretDownIcon, forward: CaretRightIcon,
  previous: CaretLeftIcon,
  up: CaretUpIcon,
  check: CheckIcon,
  done: CheckCircleIcon,
  ticked: CheckSquareIcon,
  notTicked: SquareIcon,
  chosen: RadioButtonIcon,
  notChosen: CircleIcon,
  show: EyeIcon,
  hide: EyeSlashIcon,
  list: ListBulletsIcon,
  add: PlusIcon,
  signOut: SignOutIcon,
  viralLoad: TestTubeIcon,
  infant: BabyIcon,
  discard: TrashIcon,
  send: PaperPlaneTiltIcon,
  warning: WarningCircleIcon,
  search: MagnifyingGlassIcon,
  close: XIcon,
};
