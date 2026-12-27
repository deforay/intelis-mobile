package expo.modules.reportview

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ReportViewModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ReportView")

    View(ReportView::class) {
      Events("onShown", "onFailed")

      Prop("pdf") { view: ReportView, pdf: String -> view.open(pdf) }

      OnViewDestroys { view: ReportView -> view.close() }
    }
  }
}
