// @refresh reset

import {AlertTriangle, LoaderCircle} from 'lucide-react'
import {useEffect, useRef, useState} from 'react'

import WebViewer, {WebViewerInstance, Core} from '@pdftron/webviewer'

import {APRYSE_KEY} from '@/lib/config'
import {baseUrl} from '@/lib/utils'

/**
 * A section of the document indicated by a Header element.
 *
 * Intended to match the "sections" value from the AI insights.
 */
export type Section = {
  /** Label for this section (e.g. "3.4 Biological Matrix") */
  label: string
  /**
   * Labels for this section and all its parents.
   *
   * (e.g. "Method Summary/Biological Matrix"
   */
  path: string
  /** Page number for the start of the section */
  pageNumber: number
  /** Y coordinate for the start of the section */
  y: number
}

export type Comment = {
  elementId: number | null
  author: string
  text: string
}

export type DocumentClickedEvent = {
  /** Page number for the click */
  pageNumber: number
  section: Section
  comment: Comment | null
}

type DocumentViewerSetupPart =
  | 'document-loaded'
  | 'annotations-loaded'
  | 'sections-detected'

type DocumentViewerSetupError = 'internal' | 'unsupported-file-type' | string

// Offset from the top of the page to use for bad bookmarks
const BAD_BOOKMARK_TOP_OFFSET = 12

// Vertical offset to shave off the top of the bookmark
// The bookmarks seem to be about one line-height above the actual header, which
// feels more like the end of the previous section. This offset tries to split the difference.
const BOOKMARK_OFFSET = 6

export const ROOT_SECTION_LABEL = 'Document Root'

// Regex to match the Element ID in an Alchemi comment: "Alchemi [1234]"
const RE_ALCHEMI_COMMENT = /^Alchemi \[(\d+)\]$/
// Simple prefix for filtering Alchemi comments
const ALCHEMI_PREFIX = 'Alchemi ['

// Top-level root section, before any other sections
const ROOT_SECTION: Section = {
  label: ROOT_SECTION_LABEL,
  path: ROOT_SECTION_LABEL,
  pageNumber: 1,
  y: 0,
}

// Helper for getPDFCoordinatesFromMouseEvent() value
type PDFCoordinates = {
  pageNumber: number
  x: number
  y: number
}

type Props = {
  /** URL for the document */
  url: string | null
  /** Name of the document file, must include the extension */
  name: string

  /**
   * Callback triggered when the user clicks on the document. (optional)
   *
   * Recommend useCallback() for stability - changing this value affects the event listeners
   */
  onDocumentClicked?: (event: DocumentClickedEvent) => void

  __temporaryUseWebviewerServer?: boolean
}

export default function DocumentViewer({
  url,
  name,
  onDocumentClicked,
  __temporaryUseWebviewerServer = false,
}: Props) {
  const hasMounted = useRef<boolean>(false)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [setupParts, setSetupParts] = useState<DocumentViewerSetupPart[]>([])
  const [error, setError] = useState<null | DocumentViewerSetupError>(null)

  useEffect(() => {
    if (!url) return

    const container = containerRef.current
    if (!container) return

    // Avoid remounting due to StrictMode
    if (hasMounted.current) return
    hasMounted.current = true

    // skip loading, we already know it won't work
    if (name.endsWith('.txt') || name.endsWith('.rtf')) {
      setError('unsupported-file-type')
      return
    }

    let webViewer: WebViewerInstance | null = null

    setupWebViewer({
      onDocumentClicked,
      url,
      name,
      container,
      webviewerServerURL: __temporaryUseWebviewerServer
        ? 'https://webviewer.intueri.tech'
        : undefined,
      onProgress(part) {
        setSetupParts((parts) => [...parts, part])
      },
      onError(error) {
        setError(error)
      },
    })
      .then((instance) => {
        webViewer = instance
      })
      .catch((error) => {
        setError('internal')
        console.error('DocumentViewer: could not set up WebViewer', error)
      })

    return () => {
      if (webViewer) {
        webViewer.UI.closeDocument()
      }
    }
  }, [name, url, onDocumentClicked, __temporaryUseWebviewerServer])

  return (
    <div className="relative w-full h-full">
      {error ? (
        <FluidErrorOverlay error={error} />
      ) : setupParts.includes('annotations-loaded') &&
        setupParts.includes('sections-detected') ? null : (
        <FluidLoadingOverlay />
      )}

      <div ref={containerRef} className="w-full h-full"></div>
    </div>
  )
}

function FluidLoadingOverlay() {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/50">
      <div className="text-primary">
        <LoaderCircle className="animate-spin" size={64} />
      </div>
    </div>
  )
}

function FluidErrorOverlay({error}: {error: DocumentViewerSetupError}) {
  const message =
    error === 'unsupported-file-type'
      ? 'Previewing this file type is not supported at this time.'
      : error === 'internal'
        ? 'An internal error occurred while setting up the viewer.'
        : `An unexpected error occurred: ${error}`

  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-background p-4 text-center">
      <div>
        <AlertTriangle size={36} />
      </div>
      <div className="space-y-1">
        <p className="text-md text-muted-foreground">{message}</p>
      </div>
    </div>
  )
}

const setupWebViewer = async ({
  url,
  name,
  webviewerServerURL,
  onDocumentClicked,
  onProgress,
  onError,
  container,
}: {
  url: string
  name: string
  onDocumentClicked?: (event: DocumentClickedEvent) => void
  onProgress?: (part: DocumentViewerSetupPart) => void
  onError?: (error: DocumentViewerSetupError) => void
  container: HTMLElement
  webviewerServerURL?: string
}): Promise<WebViewerInstance> => {
  let sections: Section[] | null = null
  const debugStartTime = performance.now()
  let debugPrevDebugTime = debugStartTime
  let initialMode: typeof WebViewer.Modes.SPREADSHEET_EDITOR | undefined
  let createWebViewer: WebViewer | WebViewer['Iframe']
  if (name.endsWith('.xlsx')) {
    // The spreadsheet editor is currently (v1.6) only supported in the legacy viewer
    createWebViewer = WebViewer.Iframe
    initialMode = WebViewer.Modes.SPREADSHEET_EDITOR
  } else {
    createWebViewer = WebViewer
    initialMode = undefined
  }

  const debug = (message: string, ...rest: unknown[]): void => {
    const currentTime = performance.now()
    const timestamp = Math.round(currentTime - debugStartTime) / 1000
    const delta = Math.round(currentTime - debugPrevDebugTime)
    debugPrevDebugTime = currentTime
    console.log(
      `DocumentViewerDebug[time=${timestamp}s, delta=${delta}ms]: ${message}`,
      ...rest,
    )
  }

  debug('Creating webviewer')
  const webViewer = await createWebViewer(
    {
      initialMode,
      licenseKey: APRYSE_KEY,
      webviewerServerURL,
      path: '/lib/webviewer',
      // officeEditorOptions: {
      //   initialEditMode: 'reviewing',
      // },
      // enableOfficeEditing: true,

      isReadOnly: true,

      // Hide UI elements
      // https://docs.apryse.com/web/guides/hiding-elements#finding-dataelement-attribute-values
      // https://github.com/ApryseSDK/webviewer-ui/blob/11.1/src/constants/dataElement.js
      disabledElements: [
        'editorDropdown',
        // Popup for link annotations (Table of Contents)
        'linkAnnotationPopup',
        // Comment button in annotations popup
        'annotationCommentButton',
        // Alignment button that appears when drag-selecting multiple comments
        'openAlignmentButton',
        // Popup for all comments (see setAnnotationContentOverlayHandler)
        // 'annotationContentOverlay',

        // Header buttons
        'menuButton',
        'default-ribbon-group',
        // 'panToolButton',
        'annotationEditToolButton',

        // Left Panel buttons
        'bookmarksPanel-tabPanel',
        'layersPanel-tabPanel',
        'fileAttachmentPanel-tabPanel',

        // View Controls buttons
        'fullscreenButton',
      ],
    },
    container,
  )

  const {documentViewer, annotationManager} = webViewer.Core

  // Disable the edit-related features
  documentViewer.enableReadOnlyMode()
  annotationManager.enableReadOnlyMode()

  // Select the Pan tool by default
  webViewer.UI.setToolMode(webViewer.Core.Tools.ToolNames.PAN)

  // Allow loading additional fonts used in the documents (public/fonts/)
  webViewer.Core.setCustomFontURL(`${baseUrl()}/fonts/`)

  // Initialize the app when the document is loaded
  // https://sdk.apryse.com/api/web/Core.DocumentViewer.html#event:documentLoaded
  documentViewer.addEventListener(
    webViewer.Core.DocumentViewer.Events.DOCUMENT_LOADED,
    async () => {
      // Wait for the document to actually finish loading
      debug('DOCUMENT_LOADED received, waiting for getDocumentCompletePromise')
      await documentViewer.getDocument().getDocumentCompletePromise()
      debug(`getDocumentCompletePromise() completed`)
      onProgress?.('document-loaded')
    },
  )

  // Clean up the Alchemi comments
  // https://sdk.apryse.com/api/web/Core.DocumentViewer.html#event:annotationsLoaded
  documentViewer.addEventListener(
    webViewer.Core.DocumentViewer.Events.ANNOTATIONS_LOADED,
    async () => {
      onProgress?.('annotations-loaded')
      debug('ANNOTATIONS_LOADED received, retrieving annotations')
      const annotations = annotationManager.getAnnotationsList()
      debug(`${annotations.length} annotations retrieved`)

      // Cleanup the Alchemi comments
      annotations.filter(isAlchemiComment).forEach((a) => {
        // Trim the extra whitespace
        a.setContents(a.getContents()?.trim())
        // Remove the background color
        if (
          webViewer !== null &&
          a instanceof webViewer.Core.Annotations.TextHighlightAnnotation
        ) {
          a.Color = new webViewer.Core.Annotations.Color(0, 255, 0)
          a.Opacity = 0.5
        }
      })

      debug('calling getBookmarks() via findSections')
      sections = await findSections(documentViewer)
      debug('findSections completed')
      onProgress?.('sections-detected')
    },
  )

  webViewer.UI.addEventListener(webViewer.UI.Events.LOAD_ERROR, (e) => {
    console.error('DocumentViewer: LOAD_ERROR while loading document', e)
    onError?.(e.type)
  })

  // Control which annotations popups appear
  webViewer.UI.setAnnotationContentOverlayHandler(
    (annotation: Core.Annotations.Annotation) => {
      if (isAlchemiComment(annotation)) {
        // Suppress the display of the Alchemi comments
        return null
      }

      // Return undefined for the default layout
      return
    },
  )

  // normalize to data blob object to accommodate the webviewer server
  const blob = url.startsWith('blob:') ? await (await fetch(url)).blob() : url

  webViewer.UI.loadDocument(blob, {
    filename: name,
    // enableOfficeEditing: true,
    extension: name.endsWith('.xlsx') ? 'xlsx' : undefined,
    onLoadingProgress: () => {},
    onError: (_) => {},
    cacheKey: `doc_${Date.now()}`,
    rasterizerOptions: {renderAnnots: true},
    officeOptions: {
      formatOptions: {
        displayComments: 1, // required to load comments
        // displayChangeTracking: true,
        // displayHiddenText: true,
      },
    },
  })

  if (onDocumentClicked) {
    // Handle selecting a search result
    // https://sdk.apryse.com/api/web/Core.DocumentViewer.html#event:activeSearchResultChanged
    documentViewer.addEventListener(
      webViewer.Core.DocumentViewer.Events.ACTIVE_SEARCH_RESULT_CHANGED,
      async (result: Core.Search.SearchResult) => {
        if (!result || webViewer === null) return

        // Help the type checker
        if (sections === null) return

        // Convert the search location to our coordinates
        const pageNumber = result.pageNum
        const q = result.quads[0] // No idea what type this is... not a Quad, not a Rect
        const points = q.getPoints()
        const rect = new webViewer.Core.Math.Rect(
          // Top left
          points.x4,
          points.y4,
          // Bottom right
          points.x2,
          points.y2,
        )

        // Assume a click on the center for finding the section
        const center = rect.getCenter()

        const doc = documentViewer.getDocument()
        const xy = doc.getPDFCoordinates(
          pageNumber,
          center.getX(),
          center.getY(),
        )
        const coords: PDFCoordinates = {
          pageNumber,
          ...xy,
        }

        // Find the Alchemi comment that best intersects with the search result
        const annotation =
          annotationManager
            .getAnnotationsList()
            // Limit to those on the same page as the search result
            .filter((a) => a.PageNumber === pageNumber)
            // Limit to only those that actually intersect the search result
            .filter((a) => rect.intersects(a.getRect()))
            // Limit to only Alchemi comments
            .filter(isAlchemiComment)
            // The search result box has some padding and may intersect with adjacent annotations.
            // Calculate the IoU to determine how much they overlap
            .map((a) => ({a, iou: iou(rect, a.getRect())}))
            // Sort to find the most overlapping comment
            .sort((item1, item2) => item2.iou - item1.iou)
            .map((item) => item.a)
            .at(0) ?? null

        const section = getSectionFromPdfCoordinates(sections, coords)
        const comment = parseComment(annotation)

        onDocumentClicked({
          pageNumber: coords.pageNumber,
          section,
          comment,
        })
      },
    )

    documentViewer.addEventListener(
      webViewer.Core.DocumentViewer.Events.CLICK,
      (event: MouseEvent) => {
        if (sections === null) {
          // Help the type checker
          return
        }

        // Weird Quirk: Clicking on the in-document Table of Contents jumps the
        // viewer to the target section and triggers a click event.
        // However the coordinates are weird - they are based on where the cursor
        // ended up on the target page after the jump, which may not be the target
        // section.

        const {annotation} = getAnnotationFromMouseEvent({
          webViewer,
          event,
        })

        if (annotation !== null) {
          // TODO investigate using getPDFCoordinatesFromMouseEvent instead
          const {x, y} = documentViewer
            .getDocument()
            .getPDFCoordinates(
              annotation.PageNumber,
              annotation.X,
              annotation.Y,
            )

          const section = getSectionFromPdfCoordinates(sections, {
            pageNumber: annotation.PageNumber,
            x,
            y,
          })

          const comment = parseComment(annotation)

          onDocumentClicked({
            pageNumber: annotation.PageNumber,
            section,
            comment,
          })
        } else {
          const pdfCoords: PDFCoordinates =
            documentViewer.getPDFCoordinatesFromMouseEvent(event)

          const section = getSectionFromPdfCoordinates(sections, pdfCoords)

          onDocumentClicked({
            pageNumber: pdfCoords.pageNumber,
            section,
            comment: null,
          })
        }
      },
    )

    annotationManager.addEventListener(
      webViewer.Core.AnnotationManager.Events.ANNOTATION_SELECTED,
      (annotations: Core.Annotations.Annotation[], action: string) => {
        // help the type checker
        if (sections === null) return

        if (action !== 'selected' || annotations.length !== 1) {
          // Only interested when a single Annotation is selected
          return
        }

        const annotation = annotations[0]

        const doc = documentViewer.getDocument()
        const xy = doc.getPDFCoordinates(
          annotation.PageNumber,
          annotation.X,
          annotation.Y,
        )
        const coords: PDFCoordinates = {
          pageNumber: annotation.PageNumber,
          ...xy,
        }

        const section = findMatchingSection(sections, coords)
        const comment = parseComment(annotation)

        onDocumentClicked({
          pageNumber: coords.pageNumber,
          section,
          comment,
        })
      },
    )
  }

  return webViewer
}

// Is this annotations an Alchemi comment?
function isAlchemiComment(annotation: Core.Annotations.Annotation): boolean {
  return annotation.Author?.startsWith(ALCHEMI_PREFIX) ?? false
}

// Find the sections
async function findSections(
  documentViewer: Core.DocumentViewer,
): Promise<Section[]> {
  const doc = documentViewer.getDocument()

  const sections: Section[] = []

  const bookmarks = await doc.getBookmarks()

  const walkBookmarks = async (item: Core.Bookmark, path: string) => {
    try {
      const pageNumber = item.getPageNumber() ?? null
      if (pageNumber === null) {
        // Some bookmarks are fake
        return
      }

      const label = item.getName()
      const pathStep = cleanSectionName(label)
      const itemPath = path.length > 0 ? `${path}/${pathStep}` : pathStep

      const viewerCoords = doc.getViewerCoordinates(
        pageNumber,
        item.getHorizontalPosition(),
        item.getVerticalPosition(),
      )

      // Get the layout for the page to check for bad bookmarks
      await doc.requirePage(pageNumber)
      const pageHeight = documentViewer.getPageHeight(pageNumber)
      const pageWidth = documentViewer.getPageWidth(pageNumber)
      const midPageX = Math.floor(pageWidth / 2)
      const midPageY = Math.floor(pageHeight / 2)

      // Some bookmarks have their offset at the very middle of the page
      // We'll assume that these are broken and should be at the top of the page
      const hasBadOffset =
        Math.floor(viewerCoords.x) === midPageX &&
        Math.floor(viewerCoords.y) === midPageY

      // Where on the page should the section start
      const y = hasBadOffset
        ? pageHeight - BAD_BOOKMARK_TOP_OFFSET
        : viewerCoords.y - BOOKMARK_OFFSET

      sections.push({
        label,
        path: itemPath,
        pageNumber,
        y,
      })

      // Add the sub-sections
      item.getChildren().forEach((b) => walkBookmarks(b, itemPath))
    } catch (error) {
      console.log(`ERROR: findSections "${error}"`)
    }
  }

  // Walk the entire bookmark tree
  await Promise.all(
    bookmarks.map(async (item) => {
      await walkBookmarks(item, '')
    }),
  )

  // Sort the sections by their position in the document
  sections.sort(byDocPosition)

  // sections.forEach((s) => {
  //   console.log(`[${s.pageNumber} @ ${s.y.toFixed(2)}] => ${s.label}`)
  // })

  return sections
}

// Comparator to sort sections by their position in the document
function byDocPosition(a: Section, b: Section): number {
  return a.pageNumber - b.pageNumber || b.y - a.y
}

// Clean the section name for better matching with the insights section path
function cleanSectionName(name: string): string {
  // Remove the section number:
  //  "3.2.1. Section" => "Section"
  //  "3.2.1.a Subsection" => "Subsection"
  name = name.replace(/^\d+(\.\w+)*\.? +/, '')

  // Trim any leading/trailing whitespace
  name = name.trim()

  return name
}

// Find the section that matches the location of a user event
function getSectionFromPdfCoordinates(
  sections: Section[],
  coords: PDFCoordinates,
): Section {
  // Look for the last section that starts before the location of the user event
  let match: Section = ROOT_SECTION
  const numSections = sections.length

  for (let i = 0; i < numSections; ++i) {
    const section = sections[i]
    if (
      section.pageNumber < coords.pageNumber ||
      (section.pageNumber == coords.pageNumber && section.y >= coords.y)
    ) {
      match = section
    } else {
      break
    }
  }

  console.log(
    `[${coords.pageNumber} @ ${coords.y.toFixed(2)}] CLICK => "${match.label}"`,
  )

  return match
}

// Parse an annotations to find an Alchemi comment
function parseComment(
  annotation: Core.Annotations.Annotation | null,
): Comment | null {
  if (!annotation) {
    return null
  }

  const author = annotation.Author
  const text = annotation.getContents()

  const comment: Comment = {
    author,
    text,
    elementId: null,
  }

  // Parse the Element ID from the author ("Alchemi [1234]")
  const match = author.match(RE_ALCHEMI_COMMENT)
  if (match) {
    comment.elementId = parseInt(match[1])
  }

  return comment
}

// Calculate the IoU (Intersection / Union) of the two boxes.
// This gives a score for how much the boxes overlap
function iou(box1: Core.Math.Rect, box2: Core.Math.Rect): number {
  // https://www.v7labs.com/blog/intersection-over-union-guide
  const intersection_width =
    Math.min(box1.getRight(), box2.getRight()) -
    Math.max(box1.getLeft(), box2.getLeft())
  const intersection_height =
    Math.min(box1.getBottom(), box2.getBottom()) -
    Math.max(box1.getTop(), box2.getTop())

  if (intersection_width <= 0 || intersection_height <= 0) {
    return 0
  }

  const intersection_area = intersection_width * intersection_height

  //  Calculate union area
  const box1_area =
    (box1.getRight() - box1.getLeft()) * (box1.getBottom() - box1.getTop())
  const box2_area =
    (box2.getRight() - box2.getLeft()) * (box2.getBottom() - box2.getTop())

  const union_area = box1_area + box2_area - intersection_area

  //  Calculate IoU
  const iou = intersection_area / union_area
  return iou
}

function getAnnotationFromMouseEvent({
  webViewer,
  event,
}: {
  webViewer: WebViewerInstance
  event: MouseEvent
}): {annotation: Core.Annotations.Annotation | null} {
  const {annotationManager, documentViewer} = webViewer.Core

  const annotation = annotationManager.getAnnotationByMouseEvent(event)
  if (annotation !== null) {
    // Click hit a quad, return it right away
    return {annotation}
  }

  // Click might have fallen onto a Rect outside of a Quad.
  // Annotation manager doesn't handle that, so hit-test manually

  const {pageNumber} = documentViewer.getPDFCoordinatesFromMouseEvent(event)
  const viewerCoords = documentViewer.getViewerCoordinatesFromMouseEvent(event)
  const zoom = documentViewer.getZoomLevel()
  const rectHits = annotationManager.getAnnotationsList().filter(
    (ann) =>
      ann.PageNumber === pageNumber &&
      ann instanceof webViewer.Core.Annotations.TextMarkupAnnotation &&
      webViewer.Core.Annotations.SelectionAlgorithm.boundingRectTest(
        ann,
        viewerCoords.x,
        viewerCoords.y,
        zoom,
      ),
    // This would be necessary if we hadn't already handled quads
    // && !webViewer.Core.Annotations.SelectionAlgorithm.textQuadTest(a, viewerCoords.x, viewerCoords.y),
  )

  if (rectHits.length > 0) {
    // We might want better heuristics for cases when there is more than hit (overlapping annotations). For now,
    // this is enough to cover the primary use case of making tables selectable by clicking in the white space.

    return {annotation: rectHits[0]}
  }

  return {annotation: null}
}

function findMatchingSection(
  sections: Section[],
  coords: PDFCoordinates,
): Section {
  // Look for the last section that starts before the location of the user event
  let match: Section = ROOT_SECTION
  const numSections = sections.length

  for (let i = 0; i < numSections; ++i) {
    const section = sections[i]
    if (
      section.pageNumber < coords.pageNumber ||
      (section.pageNumber == coords.pageNumber && section.y >= coords.y)
    ) {
      match = section
    } else {
      break
    }
  }

  console.log(
    `[${coords.pageNumber} @ ${coords.y.toFixed(2)}] CLICK => "${match.label}"`,
  )

  return match
}
