package expo.modules.steadyclock

import android.os.SystemClock
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class SteadyClockModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SteadyClock")

    Function("now") {
      SystemClock.elapsedRealtime().toDouble()
    }
  }
}
