/**
 * A place in a document: page, optional box, section, table cell or polygon, and any secondary
 * anchors.
 *
 * @see {@link CitationSource}
 */
export interface CitationPageAnchor {
  /**
   * The id of the cited document.
   */
  documentId: string;
  /**
   * The page number the citation points at.
   */
  pageNumber: number;
  /**
   * The box on the page, as four numbers between 0 and 1. Absent when the whole page is cited.
   */
  boundingBox?: number[];
  /**
   * The id of the section the citation points at.
   */
  sectionId?: string;
  /**
   * A reference to the table cell the citation points at.
   */
  tableCellRef?: string;
  /**
   * The corners of the cited area when it is not a box, as a flat list of coordinates between 0 and
   * 1.
   */
  polygonPoints?: number[];
  /**
   * Further places in the document that support the same citation.
   */
  secondaryAnchors?: CitationPageAnchor[];
}

/**
 * One source an answer cites: title, snippet, link, score and the document anchor it points at.
 *
 * @see {@link CitationPageAnchor}
 * @see {@link ModelTurn}
 * @see {@link RunMessage}
 */
export interface CitationSource {
  /**
   * A stable id of the citation.
   */
  citationId: string;
  /**
   * The position of the citation in the answer, as shown to the user.
   */
  index: number;
  /**
   * The title of the source.
   */
  title: string;
  /**
   * A short excerpt from the source. Absent when none was kept.
   */
  snippet?: string;
  /**
   * A link to the source. Absent when the source has no address.
   */
  uri?: string;
  /**
   * The place in the document the citation points at. Absent when the source is not a document.
   */
  anchor?: CitationPageAnchor;
  /**
   * How well the source matched the question. Absent when the retriever gave no score.
   */
  score?: number;
}
