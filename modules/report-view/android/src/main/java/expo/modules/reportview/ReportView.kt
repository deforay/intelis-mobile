package expo.modules.reportview

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.pdf.PdfRenderer
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.os.ProxyFileDescriptorCallback
import android.os.storage.StorageManager
import android.util.Base64
import android.view.GestureDetector
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.widget.OverScroller
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import kotlin.concurrent.thread

private const val MAX_ZOOM = 4f
private const val DOUBLE_TAP_ZOOM = 2.5f

/** The pixels of all pages together: about 50 MB. Two pages are sharp. A long report gets less sharp pages. */
private const val MAX_PIXELS = 12_500_000f
private const val MAX_PAGE_WIDTH = 2000

/** The pages of a PDF under each other, as wide as the view. */
class ReportView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onShown by EventDispatcher()
  private val onFailed by EventDispatcher()

  private val main = Handler(Looper.getMainLooper())
  private val paint = Paint(Paint.FILTER_BITMAP_FLAG)
  private val gap = 12 * resources.displayMetrics.density
  private val scroller = OverScroller(context)
  private var pages: List<Bitmap> = emptyList()

  /** Goes up with each PDF, so that the pages of an earlier one, or of a closed view, are dropped. */
  @Volatile
  private var turn = 0
  private var zoom = 1f
  private var left = 0f
  private var top = 0f

  fun open(pdf: String) {
    val mine = ++turn
    thread {
      val made = runCatching { render(pdf) { mine == turn } }.getOrNull()
      main.post {
        if (mine != turn) {
          made?.forEach { it.recycle() }
        } else if (made.isNullOrEmpty()) {
          onFailed(emptyMap())
        } else {
          pages.forEach { it.recycle() }
          pages = made
          zoom = 1f
          left = 0f
          top = 0f
          invalidate()
          onShown(emptyMap())
        }
      }
    }
  }

  fun close() {
    turn++
    scroller.forceFinished(true)
    pages.forEach { it.recycle() }
    pages = emptyList()
  }

  /** The pages. Stops, and keeps nothing, as soon as nobody waits for them. */
  private fun render(pdf: String, isWanted: () -> Boolean): List<Bitmap> = inMemory(Base64.decode(pdf, Base64.DEFAULT)) { file ->
    PdfRenderer(file).use { report ->
      val sizes = (0 until report.pageCount).map { index -> report.openPage(index).use { it.width to it.height } }
      val shape = sizes.sumOf { (width, height) -> height.toDouble() / width }.toFloat()
      val width = minOf(MAX_PAGE_WIDTH.toFloat(), kotlin.math.sqrt(MAX_PIXELS / shape)).toInt()
      val made = mutableListOf<Bitmap>()
      try {
        sizes.forEachIndexed { index, (pageWidth, pageHeight) ->
          check(isWanted()) { "The report is closed." }
          val page = Bitmap.createBitmap(width, maxOf(1, width * pageHeight / pageWidth), Bitmap.Config.ARGB_8888)
          made += page
          page.eraseColor(Color.WHITE)
          report.openPage(index).use { it.render(page, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY) }
        }
      } catch (error: Throwable) {
        made.forEach { it.recycle() }
        throw error
      }
      made
    }
  }

  /** Android opens a PDF only from a file. This one is not on the disk: Android asks us for its bytes. Needs Android 8. */
  private fun <T> inMemory(bytes: ByteArray, work: (ParcelFileDescriptor) -> T): T {
    val reader = HandlerThread("report").apply { start() }
    try {
      val file = object : ProxyFileDescriptorCallback() {
        override fun onGetSize() = bytes.size.toLong()

        override fun onRead(offset: Long, size: Int, data: ByteArray): Int {
          val length = minOf(size.toLong(), bytes.size - offset).coerceAtLeast(0).toInt()
          bytes.copyInto(data, 0, offset.toInt(), offset.toInt() + length)
          return length
        }

        override fun onRelease() = Unit
      }
      val storage = context.getSystemService(StorageManager::class.java)
      return storage.openProxyFileDescriptor(ParcelFileDescriptor.MODE_READ_ONLY, file, Handler(reader.looper)).use(work)
    } finally {
      reader.quitSafely()
    }
  }

  private fun heightOf(page: Bitmap) = page.height * width.toFloat() / page.width

  /** The height of all pages, before the zoom. */
  private fun contentHeight() = pages.sumOf { (heightOf(it) + gap).toDouble() }.toFloat()

  private fun moveTo(x: Float, y: Float) {
    left = x.coerceIn(0f, width * (zoom - 1))
    top = y.coerceIn(0f, maxOf(0f, contentHeight() * zoom - height))
    invalidate()
  }

  private fun zoomTo(wanted: Float, x: Float, y: Float) {
    val next = wanted.coerceIn(1f, MAX_ZOOM)
    val ratio = next / zoom
    zoom = next
    moveTo((left + x) * ratio - x, (top + y) * ratio - y)
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    // An enlarged page must not cover the title of the screen.
    canvas.clipRect(0, 0, width, height)
    var y = -top
    for (page in pages) {
      val high = heightOf(page) * zoom
      if (y < height && y + high > 0) {
        canvas.drawBitmap(page, null, RectF(-left, y, -left + width * zoom, y + high), paint)
      }
      y += high + gap * zoom
    }
  }

  override fun computeScroll() {
    if (scroller.computeScrollOffset()) {
      moveTo(scroller.currX.toFloat(), scroller.currY.toFloat())
    }
  }

  private val pinch = ScaleGestureDetector(context, object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
    override fun onScale(detector: ScaleGestureDetector): Boolean {
      zoomTo(zoom * detector.scaleFactor, detector.focusX, detector.focusY)
      return true
    }
  })

  private val drag = GestureDetector(context, object : GestureDetector.SimpleOnGestureListener() {
    override fun onDown(event: MotionEvent): Boolean {
      scroller.forceFinished(true)
      return true
    }

    override fun onScroll(first: MotionEvent?, now: MotionEvent, x: Float, y: Float): Boolean {
      moveTo(left + x, top + y)
      return true
    }

    override fun onFling(first: MotionEvent?, now: MotionEvent, x: Float, y: Float): Boolean {
      scroller.fling(
        left.toInt(), top.toInt(), -x.toInt(), -y.toInt(),
        0, (width * (zoom - 1)).toInt(), 0, maxOf(0f, contentHeight() * zoom - height).toInt()
      )
      invalidate()
      return true
    }

    override fun onDoubleTap(event: MotionEvent): Boolean {
      zoomTo(if (zoom > 1f) 1f else DOUBLE_TAP_ZOOM, event.x, event.y)
      return true
    }
  })

  init {
    setWillNotDraw(false)
    // Otherwise a finger that rests on the page cannot drag it any more.
    drag.setIsLongpressEnabled(false)
  }

  override fun onTouchEvent(event: MotionEvent): Boolean {
    pinch.onTouchEvent(event)
    if (!pinch.isInProgress) {
      drag.onTouchEvent(event)
    }
    return true
  }
}
