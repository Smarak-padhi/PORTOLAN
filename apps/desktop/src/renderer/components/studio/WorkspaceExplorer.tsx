import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { FolioThemeTokens } from './telemetryCodexTokens.js'
import { renderMarkdownWithMath } from './FloatingPanels.js'
import {
  Folder,
  FolderOpen,
  FileText,
  FileCode,
  Paperclip,
  ExternalLink,
  Plus,
  ArrowRightLeft,
  Archive,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  ChevronDown,
  Upload,
  Link as LinkIcon,
  Search,
  Brain,
} from 'lucide-react'
import { ProjectMemoryVault } from './ProjectMemoryVault.js'
import type {
  WorkspaceNode,
  WorkspaceCollection,
  WorkspaceNodeType,
  CreateWorkspaceNodeInput,
  WorkspaceFileReference,
  LinkFileReferenceInput,
} from '../../../assistant/ideasVault.js'
import type { WorkspaceContextInfo } from './CompanionDialogueFlap.js'

export interface WorkspaceExplorerProps {
  readonly initialCollection: WorkspaceCollection
  readonly tokens: FolioThemeTokens
  readonly onOpenDialogueFlap?: () => void
  readonly onSetActiveWorkspaceContext?: (context: WorkspaceContextInfo | null) => void
  readonly activeDocumentId?: string
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || isNaN(bytes)) return 'Unknown size'
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`
}

export const WorkspaceExplorer: React.FC<WorkspaceExplorerProps> = ({
  initialCollection,
  tokens,
  onOpenDialogueFlap,
  onSetActiveWorkspaceContext,
  activeDocumentId: propActiveDocId,
}) => {
  const [collection, setCollection] = useState<WorkspaceCollection>(initialCollection)
  const [nodes, setNodes] = useState<readonly WorkspaceNode[]>([])
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(propActiveDocId ?? null)
  const [searchQuery, setSearchQuery] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [expandedFolderIds, setExpandedFolderIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [projectSubView, setProjectSubView] = useState<'FILES' | 'VAULT'>('VAULT')

  // File Reference & Verification State
  const [activeFileRef, setActiveFileRef] = useState<WorkspaceFileReference | null>(null)
  const [isVerifyingFile, setIsVerifyingFile] = useState(false)
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null)
  const [isDraggingOverTree, setIsDraggingOverTree] = useState(false)

  // Edit State
  const [isEditing, setIsEditing] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editContent, setEditContent] = useState('')

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [createParentId, setCreateParentId] = useState<string | null>(null)
  const [createNodeType, setCreateNodeType] = useState<WorkspaceNodeType>('NOTE')
  const [createTitle, setCreateTitle] = useState('')
  const [createContent, setCreateContent] = useState('')
  const [createFilePath, setCreateFilePath] = useState('')

  const [isMoveModalOpen, setIsMoveModalOpen] = useState(false)
  const [movingNode, setMovingNode] = useState<WorkspaceNode | null>(null)
  const [targetParentId, setTargetParentId] = useState<string | null>(null)

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [nodeToDelete, setNodeToDelete] = useState<WorkspaceNode | null>(null)

  const [isRelinkModalOpen, setIsRelinkModalOpen] = useState(false)
  const [relinkNewPath, setRelinkNewPath] = useState('')

  // Status feedback toast
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const showStatus = (msg: string) => {
    setStatusMessage(msg)
    setTimeout(() => setStatusMessage(null), 4000)
  }

  // Load nodes from SQLite bridge
  const loadNodes = useCallback(async () => {
    try {
      const bridge = window.gravitasDesktop
      if (bridge?.listWorkspaceNodes) {
        const list = await bridge.listWorkspaceNodes(collection, showArchived)
        setNodes(list)
        // Auto-expand all folders initially
        const folderIds = list.filter((n) => n.nodeType === 'FOLDER').map((n) => n.id)
        setExpandedFolderIds(new Set(folderIds))
      }
    } catch (err: any) {
      showStatus(`Error loading workspace nodes: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }, [collection, showArchived])

  useEffect(() => {
    loadNodes()
  }, [loadNodes])

  // Sync initialCollection when prop changes
  useEffect(() => {
    setCollection(initialCollection)
  }, [initialCollection])

  const selectedNode = useMemo(() => {
    return nodes.find((n) => n.id === selectedNodeId) ?? null
  }, [nodes, selectedNodeId])

  // When selected node changes, update editing buffers, file refs, and verified context
  useEffect(() => {
    let isCancelled = false
    if (selectedNode) {
      setEditTitle(selectedNode.title)
      setEditContent(selectedNode.content)
      setIsEditing(false)

      // If it's a file reference, verify file existence on host
      if (selectedNode.nodeType === 'FILE_REF') {
        const bridge = window.gravitasDesktop
        if (bridge?.verifyFileReference) {
          setIsVerifyingFile(true)
          bridge
            .verifyFileReference(selectedNode.id)
            .then((ref) => {
              if (!isCancelled && ref) {
                setActiveFileRef(ref)
              }
            })
            .catch(() => {})
            .finally(() => {
              if (!isCancelled) setIsVerifyingFile(false)
            })
        }
      } else {
        setActiveFileRef(null)
      }

      // Backend-verified scoping (Priority E)
      const bridge = window.gravitasDesktop
      if (bridge?.resolveWorkspaceContext) {
        bridge
          .resolveWorkspaceContext(selectedNode.id)
          .then((ctx) => {
            if (!isCancelled && onSetActiveWorkspaceContext) {
              if (ctx && ctx.verified) {
                onSetActiveWorkspaceContext({
                  nodeId: ctx.nodeId,
                  collectionType: ctx.collectionType,
                  collectionName: ctx.collectionName,
                  documentTitle: ctx.documentTitle,
                  verified: true,
                  verifiedAt: ctx.verifiedAt,
                  persistedContent: ctx.persistedContent,
                })
              } else {
                onSetActiveWorkspaceContext(null)
              }
            }
          })
          .catch(() => {
            if (!isCancelled && onSetActiveWorkspaceContext) {
              onSetActiveWorkspaceContext(null)
            }
          })
      } else if (onSetActiveWorkspaceContext) {
        const parentFolder = selectedNode.parentId
          ? nodes.find((n) => n.id === selectedNode.parentId)
          : null
        onSetActiveWorkspaceContext({
          nodeId: selectedNode.id,
          collectionType: selectedNode.collection,
          collectionName:
            parentFolder ? parentFolder.title : selectedNode.collection === 'SUBJECT' ? 'Academic Subjects' : 'Engineering Projects',
          documentTitle: selectedNode.title,
          verified: true,
          persistedContent: selectedNode.content,
        })
      }
    } else {
      setActiveFileRef(null)
      if (onSetActiveWorkspaceContext) {
        onSetActiveWorkspaceContext(null)
      }
    }

    return () => {
      isCancelled = true
    }
  }, [selectedNode, nodes, onSetActiveWorkspaceContext])

  const toggleFolder = (folderId: string) => {
    setExpandedFolderIds((prev) => {
      const next = new Set(prev)
      if (next.has(folderId)) {
        next.delete(folderId)
      } else {
        next.add(folderId)
      }
      return next
    })
  }

  // Group nodes into tree hierarchy using canonical parent_id
  const { rootNodes, childrenMap } = useMemo(() => {
    const childrenMap = new Map<string, WorkspaceNode[]>()
    const rootNodes: WorkspaceNode[] = []

    const filtered = searchQuery.trim()
      ? nodes.filter(
          (n) =>
            n.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            n.content.toLowerCase().includes(searchQuery.toLowerCase())
        )
      : nodes

    for (const node of filtered) {
      if (!node.parentId) {
        rootNodes.push(node)
      } else {
        const list = childrenMap.get(node.parentId) ?? []
        list.push(node)
        childrenMap.set(node.parentId, list)
      }
    }
    return { rootNodes, childrenMap }
  }, [nodes, searchQuery])

  // Save changes to current node
  const handleSaveNode = async () => {
    if (!selectedNode) return
    try {
      const bridge = window.gravitasDesktop
      if (bridge?.updateWorkspaceNode) {
        const updated = await bridge.updateWorkspaceNode({
          id: selectedNode.id,
          title: editTitle.trim(),
          content: editContent,
        })
        showStatus(`Saved "${updated.title}" successfully.`)
        setIsEditing(false)
        await loadNodes()
      }
    } catch (err: any) {
      showStatus(`Save failed: ${err.message}`)
    }
  }

  // Create Node Action
  const handleCreateSubmit = async () => {
    if (!createTitle.trim()) {
      showStatus('Please enter a title.')
      return
    }
    try {
      const bridge = window.gravitasDesktop
      if (bridge?.createWorkspaceNode) {
        const input: CreateWorkspaceNodeInput = {
          collection,
          parentId: createParentId,
          nodeType: createNodeType,
          title: createTitle.trim(),
          content: createContent,
          metadata: createFilePath ? { filePath: createFilePath } : {},
        }
        const created = await bridge.createWorkspaceNode(input)
        showStatus(`Created ${created.nodeType} "${created.title}".`)
        setIsCreateModalOpen(false)
        setCreateTitle('')
        setCreateContent('')
        setCreateFilePath('')
        await loadNodes()
        setSelectedNodeId(created.id)
      }
    } catch (err: any) {
      showStatus(`Creation error: ${err.message}`)
    }
  }

  // Move Node Action
  const handleMoveSubmit = async () => {
    if (!movingNode) return
    try {
      const bridge = window.gravitasDesktop
      if (bridge?.moveWorkspaceNode) {
        await bridge.moveWorkspaceNode(movingNode.id, targetParentId)
        showStatus(`Moved "${movingNode.title}".`)
        setIsMoveModalOpen(false)
        setMovingNode(null)
        await loadNodes()
      }
    } catch (err: any) {
      showStatus(`Move error: ${err.message}`)
    }
  }

  // Archive / Restore Action
  const handleToggleArchive = async (node: WorkspaceNode) => {
    try {
      const bridge = window.gravitasDesktop
      if (bridge?.archiveWorkspaceNode) {
        const updated = await bridge.archiveWorkspaceNode(node.id, !node.isArchived)
        showStatus(
          updated.isArchived ? `Archived "${node.title}".` : `Restored "${node.title}".`
        )
        await loadNodes()
      }
    } catch (err: any) {
      showStatus(`Archive error: ${err.message}`)
    }
  }

  // Delete Action (Safe deletion guarantee)
  const handleDeleteSubmit = async () => {
    if (!nodeToDelete) return
    try {
      const bridge = window.gravitasDesktop
      if (bridge?.deleteWorkspaceNode) {
        const res = await bridge.deleteWorkspaceNode(nodeToDelete.id, true)
        showStatus(res.message)
        setIsDeleteModalOpen(false)
        if (selectedNodeId === nodeToDelete.id) {
          setSelectedNodeId(null)
        }
        setNodeToDelete(null)
        await loadNodes()
      }
    } catch (err: any) {
      showStatus(`Delete error: ${err.message}`)
    }
  }

  // Safe Drag & Drop File Reference Handler (Priority D)
  const handleDropFiles = async (e: React.DragEvent, targetFolderId: string | null) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDraggingOverTree(false)
    setDragOverFolderId(null)

    const files = Array.from(e.dataTransfer.files)
    if (files.length === 0) return

    const bridge = window.gravitasDesktop
    if (!bridge?.linkFileReference) {
      showStatus('File reference linking is not available.')
      return
    }

    let linkedCount = 0
    for (const file of files) {
      const rawPath = bridge.getPathForFile ? bridge.getPathForFile(file) : (file as any).path
      if (!rawPath || typeof rawPath !== 'string') continue
      try {
        const res = await bridge.linkFileReference({
          collection,
          parentId: targetFolderId,
          targetPath: rawPath,
          displayName: file.name,
        })
        linkedCount++
        setSelectedNodeId(res.node.id)
      } catch (err: any) {
        showStatus(`Linking failed for ${file.name}: ${err.message}`)
      }
    }

    if (linkedCount > 0) {
      showStatus(`Linked ${linkedCount} local file reference(s) (host files untouched).`)
      await loadNodes()
    }
  }

  // Relink File Reference Action
  const handleRelinkSubmit = async () => {
    if (!selectedNode || !relinkNewPath.trim()) return
    try {
      const bridge = window.gravitasDesktop
      if (bridge?.relinkFileReference) {
        const updatedRef = await bridge.relinkFileReference(selectedNode.id, relinkNewPath.trim())
        setActiveFileRef(updatedRef)
        showStatus(`Relinked to "${updatedRef.displayName}".`)
        setIsRelinkModalOpen(false)
        setRelinkNewPath('')
        await loadNodes()
      }
    } catch (err: any) {
      showStatus(`Relink failed: ${err.message}`)
    }
  }

  // Open Location in File Explorer
  const handleOpenLocation = async (targetPath: string) => {
    const bridge = window.gravitasDesktop
    if (bridge?.openFileLocation) {
      const res = await bridge.openFileLocation(targetPath)
      if (res.success) {
        showStatus('Opened file location in Windows Explorer.')
      } else {
        showStatus(`Could not open location: ${(res as any).error || 'Path not found'}`)
      }
    }
  }

  // Available parent folders for moving (excluding self and descendants)
  const availableParents = useMemo(() => {
    if (!movingNode) return []
    const invalidIds = new Set<string>([movingNode.id])

    // Find all descendants of movingNode
    const queue = [movingNode.id]
    while (queue.length > 0) {
      const curr = queue.shift()!
      const children = nodes.filter((n) => n.parentId === curr)
      for (const child of children) {
        invalidIds.add(child.id)
        if (child.nodeType === 'FOLDER') {
          queue.push(child.id)
        }
      }
    }

    return nodes.filter(
      (n) => n.collection === movingNode.collection && n.nodeType === 'FOLDER' && !invalidIds.has(n.id)
    )
  }, [nodes, movingNode])

  // Recursive tree item renderer with enhanced typography and distinction (Priority A)
  const renderTreeItem = (node: WorkspaceNode, depth = 0) => {
    const isFolder = node.nodeType === 'FOLDER'
    const isExpanded = expandedFolderIds.has(node.id)
    const children = childrenMap.get(node.id) ?? []
    const isSelected = selectedNodeId === node.id
    const isRootFolder = depth === 0 && isFolder
    const isDropTarget = dragOverFolderId === node.id

    // Icon component resolution
    const renderNodeIcon = () => {
      if (isFolder) {
        return isExpanded ? (
          <FolderOpen size={15} color={tokens.accentBrass} style={{ flexShrink: 0 }} />
        ) : (
          <Folder size={15} color={tokens.accentBrass} style={{ flexShrink: 0 }} />
        )
      }
      if (node.nodeType === 'DOCUMENT') {
        return <FileCode size={14} color={tokens.accentBrass} style={{ flexShrink: 0 }} />
      }
      if (node.nodeType === 'FILE_REF') {
        return <LinkIcon size={14} color={tokens.accentTelemetry} style={{ flexShrink: 0 }} />
      }
      return <FileText size={14} color={tokens.textSecondary} style={{ flexShrink: 0 }} />
    }

    return (
      <div key={node.id} style={{ display: 'flex', flexDirection: 'column' }}>
        <div
          id={`workspace-node-${node.id}`}
          onClick={() => setSelectedNodeId(node.id)}
          onDragOver={(e) => {
            if (isFolder) {
              e.preventDefault()
              e.stopPropagation()
              setDragOverFolderId(node.id)
            }
          }}
          onDragLeave={() => {
            if (isFolder) setDragOverFolderId(null)
          }}
          onDrop={(e) => {
            if (isFolder) handleDropFiles(e, node.id)
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: isRootFolder ? '6px 10px' : '5px 8px',
            paddingLeft: isRootFolder ? '10px' : `${depth * 16 + 10}px`,
            borderRadius: '5px',
            margin: isRootFolder ? '3px 0' : '1px 0',
            backgroundColor: isDropTarget
              ? 'rgba(212, 163, 115, 0.25)'
              : isSelected
              ? tokens.name === 'slate'
                ? 'rgba(212, 163, 115, 0.16)'
                : 'rgba(158, 84, 44, 0.14)'
              : isRootFolder
              ? tokens.name === 'slate'
                ? 'rgba(255, 255, 255, 0.025)'
                : 'rgba(0, 0, 0, 0.02)'
              : 'transparent',
            borderLeft: isSelected ? `3px solid ${tokens.accentBrass}` : '3px solid transparent',
            border: isDropTarget ? `1px dashed ${tokens.accentBrass}` : undefined,
            color: isSelected
              ? tokens.textPrimary
              : node.isArchived
              ? tokens.textMuted
              : isRootFolder
              ? tokens.textPrimary
              : tokens.textSecondary,
            fontSize: isRootFolder ? '12.5px' : '12px',
            fontFamily: tokens.fontSans,
            cursor: 'pointer',
            transition: 'background-color 0.1s ease, border-color 0.1s ease',
            userSelect: 'none',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0, flex: 1 }}>
            {isFolder ? (
              <span
                onClick={(e) => {
                  e.stopPropagation()
                  toggleFolder(node.id)
                }}
                style={{
                  cursor: 'pointer',
                  width: '14px',
                  height: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: tokens.textMuted,
                  flexShrink: 0,
                }}
              >
                {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </span>
            ) : (
              <span style={{ width: '14px', display: 'inline-block', flexShrink: 0 }} />
            )}

            {renderNodeIcon()}

            <span
              title={node.title}
              aria-label={node.title}
              style={{
                fontWeight: isSelected ? 600 : isRootFolder ? 600 : 400,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                textDecoration: node.isArchived ? 'line-through' : 'none',
                minWidth: 0,
              }}
            >
              {node.title}
            </span>

            {/* Folder child count pill */}
            {isFolder && children.length > 0 && (
              <span
                style={{
                  fontSize: '9.5px',
                  fontFamily: tokens.fontMono,
                  color: tokens.textMuted,
                  backgroundColor: tokens.bgElevated,
                  padding: '1px 5px',
                  borderRadius: '10px',
                  flexShrink: 0,
                }}
              >
                {children.length}
              </span>
            )}
          </div>

          {/* Quick Item Actions (Clear accessible controls, Priority A) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '3px',
              opacity: isSelected ? 1 : 0.65,
              flexShrink: 0,
            }}
          >
            {isFolder && (
              <button
                title="Add Note or Document"
                aria-label="Add Note or Document"
                onClick={(e) => {
                  e.stopPropagation()
                  setCreateParentId(node.id)
                  setCreateNodeType('NOTE')
                  setIsCreateModalOpen(true)
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: tokens.textMuted,
                  cursor: 'pointer',
                  padding: '3px',
                  borderRadius: '3px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Plus size={12} />
              </button>
            )}

            <button
              title="Move in Hierarchy"
              aria-label="Move Node"
              onClick={(e) => {
                e.stopPropagation()
                setMovingNode(node)
                setTargetParentId(node.parentId)
                setIsMoveModalOpen(true)
              }}
              style={{
                background: 'transparent',
                border: 'none',
                color: tokens.textMuted,
                cursor: 'pointer',
                padding: '3px',
                borderRadius: '3px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ArrowRightLeft size={11} />
            </button>

            <button
              title={node.isArchived ? 'Restore Node' : 'Archive Node'}
              aria-label={node.isArchived ? 'Restore Node' : 'Archive Node'}
              onClick={(e) => {
                e.stopPropagation()
                handleToggleArchive(node)
              }}
              style={{
                background: 'transparent',
                border: 'none',
                color: tokens.textMuted,
                cursor: 'pointer',
                padding: '3px',
                borderRadius: '3px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Archive size={11} />
            </button>

            <button
              title="Delete Database Record (Host files untouched)"
              aria-label="Delete Record"
              onClick={(e) => {
                e.stopPropagation()
                setNodeToDelete(node)
                setIsDeleteModalOpen(true)
              }}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#E06C75',
                cursor: 'pointer',
                padding: '3px',
                borderRadius: '3px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Trash2 size={11} />
            </button>
          </div>
        </div>

        {/* Children Render with subtle guide line */}
        {isFolder && isExpanded && children.length > 0 && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              borderLeft: `1px solid ${
                tokens.name === 'slate' ? 'rgba(255, 255, 255, 0.07)' : 'rgba(0, 0, 0, 0.08)'
              }`,
              marginLeft: `${depth * 16 + 16}px`,
              paddingLeft: '4px',
            }}
          >
            {children.map((child) => renderTreeItem(child, depth + 1))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div
      id="workspace-explorer"
      style={{
        flex: 1,
        display: 'flex',
        height: '100%',
        backgroundColor: tokens.bgMain,
        color: tokens.textPrimary,
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      {/* ── LEFT PANE: WORKSPACE TREE & COLLECTION SELECTOR ── */}
      <div
        style={{
          width: '280px',
          minWidth: '240px',
          maxWidth: '360px',
          borderRight: `1px solid ${tokens.borderHairline}`,
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: tokens.bgSurface,
          overflow: 'hidden',
          flexShrink: 0,
        }}
      >
        {/* Collection Selector Tabs */}
        <div
          style={{
            display: 'flex',
            backgroundColor: tokens.bgElevated,
            borderBottom: `1px solid ${tokens.borderHairline}`,
            padding: '4px 6px 0 6px',
            gap: '4px',
          }}
        >
          <button
            id="tab-collection-subjects"
            onClick={() => {
              setCollection('SUBJECT')
              loadNodes()
            }}
            style={{
              flex: 1,
              padding: '6px 8px',
              border: 'none',
              borderBottom: collection === 'SUBJECT' ? `2px solid ${tokens.accentBrass}` : '2px solid transparent',
              backgroundColor: 'transparent',
              color: collection === 'SUBJECT' ? tokens.textPrimary : tokens.textMuted,
              fontWeight: collection === 'SUBJECT' ? 700 : 500,
              fontFamily: tokens.fontMono,
              fontSize: '11px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            <span>📚</span>
            <span>Subjects</span>
          </button>
          <button
            id="tab-collection-projects"
            onClick={() => {
              setCollection('PROJECT')
              loadNodes()
            }}
            style={{
              flex: 1,
              padding: '6px 8px',
              border: 'none',
              borderBottom: collection === 'PROJECT' ? `2px solid ${tokens.accentBrass}` : '2px solid transparent',
              backgroundColor: 'transparent',
              color: collection === 'PROJECT' ? tokens.textPrimary : tokens.textMuted,
              fontWeight: collection === 'PROJECT' ? 700 : 500,
              fontFamily: tokens.fontMono,
              fontSize: '11px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            <span>🛠️</span>
            <span>Projects</span>
          </button>
        </div>

        {/* Toolbar: Search & Action Buttons */}
        <div
          style={{
            padding: '8px 10px',
            borderBottom: `1px solid ${tokens.borderHairline}`,
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div style={{ position: 'relative', width: '100%' }}>
            <input
              id="workspace-search-input"
              type="text"
              placeholder={`Search ${collection === 'SUBJECT' ? 'subjects & notes...' : 'projects & docs...'}`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '5px 8px 5px 26px',
                backgroundColor: tokens.bgMain,
                border: `1px solid ${tokens.borderHairline}`,
                borderRadius: '4px',
                color: tokens.textPrimary,
                fontSize: '11px',
                fontFamily: tokens.fontSans,
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
            <Search
              size={12}
              color={tokens.textMuted}
              style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '4px' }}>
              <button
                id="btn-new-folder"
                onClick={() => {
                  setCreateParentId(null)
                  setCreateNodeType('FOLDER')
                  setIsCreateModalOpen(true)
                }}
                style={{
                  padding: '3px 8px',
                  backgroundColor: tokens.bgElevated,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '4px',
                  color: tokens.textPrimary,
                  fontSize: '11px',
                  fontFamily: tokens.fontMono,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <Plus size={11} /> Folder
              </button>

              <button
                id="btn-new-document"
                onClick={() => {
                  setCreateParentId(null)
                  setCreateNodeType(collection === 'SUBJECT' ? 'NOTE' : 'DOCUMENT')
                  setIsCreateModalOpen(true)
                }}
                style={{
                  padding: '3px 8px',
                  backgroundColor: tokens.bgElevated,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '4px',
                  color: tokens.textPrimary,
                  fontSize: '11px',
                  fontFamily: tokens.fontMono,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <Plus size={11} /> {collection === 'SUBJECT' ? 'Note' : 'Doc'}
              </button>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '10px',
                fontFamily: tokens.fontMono,
                color: tokens.textMuted,
                cursor: 'pointer',
              }}
            >
              <input
                id="checkbox-show-archived"
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                style={{ margin: 0 }}
              />
              Archived
            </label>
          </div>
        </div>

        {/* Tree List Container with Safe Drop Support (Priority D) */}
        <div
          id="workspace-tree-container"
          onDragOver={(e) => {
            e.preventDefault()
            setIsDraggingOverTree(true)
          }}
          onDragLeave={() => setIsDraggingOverTree(false)}
          onDrop={(e) => handleDropFiles(e, null)}
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '8px 6px',
            backgroundColor: isDraggingOverTree
              ? tokens.name === 'slate'
                ? 'rgba(212, 163, 115, 0.08)'
                : 'rgba(158, 84, 44, 0.06)'
              : 'transparent',
            border: isDraggingOverTree ? `1px dashed ${tokens.accentBrass}` : undefined,
            transition: 'background-color 0.15s ease',
          }}
        >
          {loading ? (
            <div style={{ padding: '16px', fontSize: '11px', color: tokens.textMuted, textAlign: 'center' }}>
              Loading workspace tree...
            </div>
          ) : rootNodes.length === 0 ? (
            <div
              style={{
                padding: '24px 16px',
                fontSize: '11.5px',
                color: tokens.textMuted,
                textAlign: 'center',
                lineHeight: 1.5,
              }}
            >
              {searchQuery
                ? 'No matching workspace items.'
                : `No ${collection === 'SUBJECT' ? 'subjects' : 'projects'} created yet. Click "+ Folder" or drop files to link references.`}
            </div>
          ) : (
            rootNodes.map((node) => renderTreeItem(node, 0))
          )}
        </div>

        {/* Drag & drop footer indicator */}
        <div
          style={{
            padding: '6px 10px',
            borderTop: `1px solid ${tokens.borderHairline}`,
            fontSize: '9.5px',
            fontFamily: tokens.fontMono,
            color: tokens.textMuted,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: tokens.bgElevated,
          }}
        >
          <span>Drop files/folders to link</span>
          <span style={{ color: tokens.accentBrass }}>Host safe</span>
        </div>
      </div>

      {/* ── RIGHT PANE: ACTIVE DOCUMENT / NODE DETAILS ── */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: tokens.bgMain,
          overflow: 'hidden',
        }}
      >
        {selectedNode ? (
          <>
            {/* Header / Breadcrumb Bar */}
            <div
              style={{
                padding: '10px 18px',
                borderBottom: `1px solid ${tokens.borderHairline}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: tokens.bgSurface,
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  minWidth: 0,
                  flex: 1,
                  overflow: 'hidden',
                  marginRight: '12px',
                }}
              >
                <span
                  style={{
                    padding: '2px 6px',
                    borderRadius: '4px',
                    fontSize: '10px',
                    fontFamily: tokens.fontMono,
                    backgroundColor: tokens.tagBg,
                    color: tokens.tagText,
                    fontWeight: 600,
                    flexShrink: 0,
                  }}
                >
                  {selectedNode.nodeType}
                </span>

                <h2
                  id="active-document-title"
                  title={selectedNode.title}
                  style={{
                    margin: 0,
                    fontSize: '15px',
                    fontWeight: 700,
                    fontFamily: tokens.fontSans,
                    color: tokens.textPrimary,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    minWidth: 0,
                  }}
                >
                  {selectedNode.title}
                </h2>

                {/* Canonical Project Root Sub-View Toggle (Files & Notes vs Memory Vault) */}
                {selectedNode.collection === 'PROJECT' && selectedNode.nodeType === 'FOLDER' && !selectedNode.parentId && (
                  <div
                    style={{
                      display: 'flex',
                      backgroundColor: tokens.bgElevated,
                      borderRadius: '4px',
                      padding: '2px',
                      border: `1px solid ${tokens.borderHairline}`,
                      marginLeft: '10px',
                    }}
                  >
                    <button
                      id="btn-subview-vault"
                      onClick={() => setProjectSubView('VAULT')}
                      style={{
                        padding: '3px 8px',
                        border: 'none',
                        borderRadius: '3px',
                        backgroundColor: projectSubView === 'VAULT' ? tokens.accentBrass : 'transparent',
                        color: projectSubView === 'VAULT' ? '#101214' : tokens.textSecondary,
                        fontSize: '10.5px',
                        fontFamily: tokens.fontMono,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <Brain size={12} /> Memory Vault (7 Docs)
                    </button>
                    <button
                      id="btn-subview-files"
                      onClick={() => setProjectSubView('FILES')}
                      style={{
                        padding: '3px 8px',
                        border: 'none',
                        borderRadius: '3px',
                        backgroundColor: projectSubView === 'FILES' ? tokens.accentBrass : 'transparent',
                        color: projectSubView === 'FILES' ? '#101214' : tokens.textSecondary,
                        fontSize: '10.5px',
                        fontFamily: tokens.fontMono,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <FolderOpen size={12} /> Files & Notes
                    </button>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                <button
                  id="btn-scope-companion"
                  onClick={() => {
                    if (onOpenDialogueFlap) onOpenDialogueFlap()
                    showStatus(`Scoped companion dialogue to "${selectedNode.title}".`)
                  }}
                  title="Open companion dialogue scoped to this document"
                  style={{
                    padding: '4px 10px',
                    backgroundColor: 'rgba(212, 163, 115, 0.15)',
                    border: `1px solid ${tokens.accentBrass}`,
                    borderRadius: '4px',
                    color: tokens.accentBrass,
                    fontSize: '11px',
                    fontFamily: tokens.fontMono,
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                >
                  💬 Scope Companion
                </button>

                {selectedNode.nodeType !== 'FILE_REF' && (
                  <button
                    id="btn-edit-toggle"
                    onClick={() => setIsEditing(!isEditing)}
                    style={{
                      padding: '4px 10px',
                      backgroundColor: isEditing ? tokens.accentBrass : tokens.bgElevated,
                      border: `1px solid ${tokens.borderHairline}`,
                      borderRadius: '4px',
                      color: isEditing ? '#101214' : tokens.textPrimary,
                      fontSize: '11px',
                      fontFamily: tokens.fontMono,
                      cursor: 'pointer',
                      fontWeight: 600,
                    }}
                  >
                    {isEditing ? 'Cancel Edit' : 'Edit Note'}
                  </button>
                )}
              </div>
            </div>

            {/* Content Display or Editor with Calm Reading Measure (Priority A) or Project Memory Vault */}
            {selectedNode.collection === 'PROJECT' && selectedNode.nodeType === 'FOLDER' && !selectedNode.parentId && projectSubView === 'VAULT' ? (
              <ProjectMemoryVault
                key={`vault-${selectedNode.id}`}
                projectNodeId={selectedNode.id}
                projectTitle={selectedNode.title}
                tokens={tokens}
              />
            ) : (
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '24px 32px',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              {isEditing ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', flex: 1, maxWidth: '760px', width: '100%', margin: '0 auto' }}>
                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '11px',
                        fontFamily: tokens.fontMono,
                        color: tokens.textMuted,
                        marginBottom: '4px',
                      }}
                    >
                      Document Title:
                    </label>
                    <input
                      id="edit-title-input"
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        backgroundColor: tokens.bgSurface,
                        border: `1px solid ${tokens.borderHairline}`,
                        borderRadius: '4px',
                        color: tokens.textPrimary,
                        fontSize: '14px',
                        fontFamily: tokens.fontSans,
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>

                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '11px',
                        fontFamily: tokens.fontMono,
                        color: tokens.textMuted,
                        marginBottom: '4px',
                      }}
                    >
                      Markdown & KaTeX Content:
                    </label>
                    <textarea
                      id="edit-content-textarea"
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      style={{
                        flex: 1,
                        minHeight: '300px',
                        padding: '12px 14px',
                        backgroundColor: tokens.bgSurface,
                        border: `1px solid ${tokens.borderHairline}`,
                        borderRadius: '4px',
                        color: tokens.textPrimary,
                        fontSize: '12.5px',
                        fontFamily: tokens.fontMono,
                        lineHeight: 1.65,
                        boxSizing: 'border-box',
                        resize: 'vertical',
                      }}
                    />
                  </div>

                  <div>
                    <button
                      id="btn-save-node"
                      onClick={handleSaveNode}
                      style={{
                        padding: '7px 18px',
                        backgroundColor: tokens.accentBrass,
                        border: 'none',
                        borderRadius: '4px',
                        color: '#101214',
                        fontWeight: 700,
                        fontSize: '12px',
                        fontFamily: tokens.fontMono,
                        cursor: 'pointer',
                      }}
                    >
                      Save to SQLite Database
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ maxWidth: '760px', width: '100%', margin: '0 auto', lineHeight: 1.68 }}>
                  {/* Scoped Editorial Typography Stylesheet (Priority A) */}
                  <style>{`
                    .gravitas-folio-reader {
                      font-family: ${tokens.fontSans};
                      color: ${tokens.textSecondary};
                      line-height: 1.68;
                      font-size: 14.5px;
                    }
                    .gravitas-folio-reader h1 {
                      font-family: ${tokens.fontFolio};
                      font-size: 26px;
                      font-weight: 600;
                      color: ${tokens.textPrimary};
                      line-height: 1.28;
                      margin-top: 28px;
                      margin-bottom: 12px;
                      letter-spacing: -0.01em;
                    }
                    .gravitas-folio-reader h2 {
                      font-family: ${tokens.fontFolio};
                      font-size: 20px;
                      font-weight: 600;
                      color: ${tokens.textPrimary};
                      line-height: 1.32;
                      margin-top: 24px;
                      margin-bottom: 10px;
                      letter-spacing: -0.01em;
                    }
                    .gravitas-folio-reader h3 {
                      font-family: ${tokens.fontFolio};
                      font-size: 16px;
                      font-weight: 600;
                      color: ${tokens.textPrimary};
                      line-height: 1.36;
                      margin-top: 20px;
                      margin-bottom: 8px;
                    }
                    .gravitas-folio-reader p {
                      margin-top: 0;
                      margin-bottom: 16px;
                      line-height: 1.68;
                    }
                    .gravitas-folio-reader ul, .gravitas-folio-reader ol {
                      padding-left: 24px;
                      margin-top: 0;
                      margin-bottom: 16px;
                    }
                    .gravitas-folio-reader li {
                      margin-bottom: 6px;
                      line-height: 1.62;
                    }
                    .gravitas-folio-reader code {
                      font-family: ${tokens.fontMono};
                      font-size: 12.5px;
                      background-color: ${tokens.codeBg};
                      border: 1px solid ${tokens.codeBorder};
                      border-radius: 4px;
                      padding: 2px 6px;
                      color: ${tokens.accentBrass};
                    }
                    .gravitas-folio-reader pre {
                      background-color: ${tokens.codeBg};
                      border: 1px solid ${tokens.codeBorder};
                      border-radius: 6px;
                      padding: 14px 16px;
                      overflow-x: auto;
                      margin: 18px 0;
                    }
                    .gravitas-folio-reader pre code {
                      background: transparent;
                      border: none;
                      padding: 0;
                      color: ${tokens.textPrimary};
                      font-size: 12px;
                      line-height: 1.55;
                    }
                    .gravitas-folio-reader blockquote {
                      border-left: 3px solid ${tokens.accentBrass};
                      margin: 18px 0;
                      padding: 8px 16px;
                      background-color: ${tokens.bgElevated};
                      color: ${tokens.textMuted};
                      font-style: italic;
                      border-radius: 0 4px 4px 0;
                    }
                    .gravitas-folio-reader .katex-display-math {
                      background-color: ${tokens.mathDisplayBg};
                      border: 1px solid ${tokens.mathDisplayBorder};
                      border-radius: 6px;
                      padding: 12px 16px;
                      margin: 18px 0;
                      overflow-x: auto;
                    }
                  `}</style>

                  {/* Document Title Header in Editorial Serif (Priority A) */}
                  <h1
                    style={{
                      fontFamily: tokens.fontFolio,
                      fontSize: '28px',
                      fontWeight: 600,
                      lineHeight: 1.25,
                      color: tokens.textPrimary,
                      marginTop: '4px',
                      marginBottom: '18px',
                      letterSpacing: '-0.01em',
                    }}
                  >
                    {selectedNode.title}
                  </h1>

                  {/* Safe File Reference Inspection Card (Priority D) */}
                  {selectedNode.nodeType === 'FILE_REF' && (
                    <div
                      style={{
                        padding: '16px',
                        backgroundColor: tokens.bgElevated,
                        border: `1px solid ${
                          activeFileRef && !activeFileRef.existsOnDisk ? '#E0A96D' : tokens.borderHairline
                        }`,
                        borderRadius: '8px',
                        marginBottom: '24px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '12px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Paperclip size={16} color={tokens.accentBrass} />
                          <span
                            style={{
                              fontSize: '12px',
                              fontFamily: tokens.fontMono,
                              fontWeight: 700,
                              color: tokens.textPrimary,
                            }}
                          >
                            Local Host Reference Link
                          </span>
                        </div>

                        {/* Existence Badge */}
                        {activeFileRef?.existsOnDisk ? (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 8px',
                              backgroundColor: 'rgba(129, 178, 154, 0.15)',
                              border: '1px solid rgba(129, 178, 154, 0.35)',
                              borderRadius: '10px',
                              fontSize: '10px',
                              fontFamily: tokens.fontMono,
                              color: '#81B29A',
                            }}
                          >
                            <CheckCircle2 size={11} /> Host File Verified
                          </span>
                        ) : (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 8px',
                              backgroundColor: 'rgba(224, 169, 109, 0.15)',
                              border: '1px solid rgba(224, 169, 109, 0.4)',
                              borderRadius: '10px',
                              fontSize: '10px',
                              fontFamily: tokens.fontMono,
                              color: '#E0A96D',
                            }}
                          >
                            <AlertTriangle size={11} /> Missing / Moved on Host
                          </span>
                        )}
                      </div>

                      {/* Path Details */}
                      <div
                        style={{
                          backgroundColor: tokens.bgMain,
                          padding: '10px 12px',
                          borderRadius: '6px',
                          border: `1px solid ${tokens.borderHairline}`,
                          fontSize: '11px',
                          fontFamily: tokens.fontMono,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                          <span style={{ color: tokens.textMuted, flexShrink: 0 }}>Target Path:</span>
                          <span style={{ color: tokens.textPrimary, wordBreak: 'break-all' }}>
                            {activeFileRef?.targetPath ||
                              (selectedNode.metadata as any)?.targetPath ||
                              (selectedNode.metadata as any)?.filePath ||
                              'Unknown Path'}
                          </span>
                        </div>

                        <div style={{ display: 'flex', gap: '16px', color: tokens.textMuted, fontSize: '10.5px' }}>
                          <span>
                            Type:{' '}
                            <strong style={{ color: tokens.textSecondary }}>
                              {activeFileRef?.isDirectory ? 'Directory' : activeFileRef?.mimeHint || 'File'}
                            </strong>
                          </span>
                          {!activeFileRef?.isDirectory && activeFileRef?.fileSizeBytes !== null && (
                            <span>
                              Size:{' '}
                              <strong style={{ color: tokens.textSecondary }}>
                                {formatBytes(activeFileRef?.fileSizeBytes)}
                              </strong>
                            </span>
                          )}
                          {activeFileRef?.lastVerifiedAt && (
                            <span>
                              Verified:{' '}
                              <strong style={{ color: tokens.textSecondary }}>
                                {new Date(activeFileRef.lastVerifiedAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </strong>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        {activeFileRef?.existsOnDisk && (
                          <button
                            id="btn-open-file-location"
                            onClick={() => handleOpenLocation(activeFileRef.targetPath)}
                            style={{
                              padding: '5px 12px',
                              backgroundColor: tokens.bgSurface,
                              border: `1px solid ${tokens.borderHairline}`,
                              borderRadius: '4px',
                              color: tokens.textPrimary,
                              fontSize: '11px',
                              fontFamily: tokens.fontMono,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                            }}
                          >
                            <ExternalLink size={12} /> Open Location in Explorer
                          </button>
                        )}

                        <button
                          id="btn-relink-file-reference"
                          onClick={() => {
                            setRelinkNewPath(activeFileRef?.targetPath || '')
                            setIsRelinkModalOpen(true)
                          }}
                          style={{
                            padding: '5px 12px',
                            backgroundColor: 'transparent',
                            border: `1px solid ${tokens.borderHairline}`,
                            borderRadius: '4px',
                            color: tokens.accentBrass,
                            fontSize: '11px',
                            fontFamily: tokens.fontMono,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                          }}
                        >
                          <ArrowRightLeft size={12} /> Relink Reference...
                        </button>
                      </div>

                      {/* Non-destructive Security Assurance */}
                      <div
                        style={{
                          fontSize: '10px',
                          fontFamily: tokens.fontMono,
                          color: tokens.textMuted,
                          borderTop: `1px solid ${tokens.borderHairline}`,
                          paddingTop: '8px',
                          lineHeight: 1.4,
                        }}
                      >
                        🔒 <strong>Zero Host Alteration Guarantee</strong>: GRAVITAS treats local paths as references only. Host file bodies are never modified, moved, copied, or transmitted.
                      </div>
                    </div>
                  )}

                  {/* Document Markdown & KaTeX Viewer */}
                  <div id="active-document-content" className="gravitas-folio-reader">
                    {selectedNode.content.trim() ? (
                      <div
                        dangerouslySetInnerHTML={{
                          __html: renderMarkdownWithMath(selectedNode.content),
                        }}
                      />
                    ) : (
                      <p style={{ color: tokens.textMuted, fontStyle: 'italic', margin: '20px 0' }}>
                        This {selectedNode.nodeType.toLowerCase()} is currently empty. Click "Edit Note" to add Markdown and formulas.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
          </>
        ) : (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: tokens.textMuted,
              gap: '12px',
            }}
          >
            <span style={{ fontSize: '32px' }}>{collection === 'SUBJECT' ? '📚' : '🛠️'}</span>
            <div style={{ fontSize: '13px', fontFamily: tokens.fontSans, fontWeight: 500 }}>
              Select a subject note or project document to review and edit
            </div>
            <div style={{ fontSize: '11px', fontFamily: tokens.fontMono }}>
              Hierarchy is canonically managed via SQLite foreign keys.
            </div>
          </div>
        )}
      </div>

      {/* ── MODAL: CREATE WORKSPACE NODE ── */}
      {isCreateModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100,
          }}
        >
          <div
            style={{
              width: '440px',
              backgroundColor: tokens.bgSurface,
              border: `1px solid ${tokens.borderHairline}`,
              borderRadius: '8px',
              padding: '20px',
              boxShadow: tokens.shadowFlap,
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <h3 style={{ margin: 0, fontSize: '14px', color: tokens.textPrimary, fontFamily: tokens.fontSans }}>
              New {createNodeType === 'FOLDER' ? 'Folder' : createNodeType === 'NOTE' ? 'Subject Note' : 'Project Document'}
            </h3>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.textMuted, marginBottom: '4px' }}>
                Type:
              </label>
              <select
                value={createNodeType}
                onChange={(e) => setCreateNodeType(e.target.value as WorkspaceNodeType)}
                style={{
                  width: '100%',
                  padding: '6px',
                  backgroundColor: tokens.bgElevated,
                  border: `1px solid ${tokens.borderHairline}`,
                  color: tokens.textPrimary,
                  borderRadius: '4px',
                  fontSize: '11px',
                  fontFamily: tokens.fontMono,
                }}
              >
                <option value="FOLDER">📁 Folder</option>
                <option value="NOTE">📝 Note</option>
                <option value="DOCUMENT">📄 Document</option>
                <option value="FILE_REF">🔗 Local File Reference</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.textMuted, marginBottom: '4px' }}>
                Title:
              </label>
              <input
                id="create-node-title-input"
                type="text"
                value={createTitle}
                onChange={(e) => setCreateTitle(e.target.value)}
                placeholder="e.g. Algorithms Lecture 04, Architecture Spec..."
                style={{
                  width: '100%',
                  padding: '6px 10px',
                  backgroundColor: tokens.bgElevated,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '4px',
                  color: tokens.textPrimary,
                  fontSize: '12px',
                  fontFamily: tokens.fontSans,
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {createNodeType === 'FILE_REF' && (
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.textMuted, marginBottom: '4px' }}>
                  Target Local File Path:
                </label>
                <input
                  type="text"
                  value={createFilePath}
                  onChange={(e) => setCreateFilePath(e.target.value)}
                  placeholder="e.g. C:\Users\...\paper.pdf"
                  style={{
                    width: '100%',
                    padding: '6px 10px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderHairline}`,
                    borderRadius: '4px',
                    color: tokens.textPrimary,
                    fontSize: '11px',
                    fontFamily: tokens.fontMono,
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            )}

            {createNodeType !== 'FOLDER' && createNodeType !== 'FILE_REF' && (
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.textMuted, marginBottom: '4px' }}>
                  Initial Content (Markdown & KaTeX):
                </label>
                <textarea
                  id="create-node-content-textarea"
                  value={createContent}
                  onChange={(e) => setCreateContent(e.target.value)}
                  placeholder="Enter notes, equations $$E=mc^2$$, or specifications..."
                  style={{
                    width: '100%',
                    height: '100px',
                    padding: '6px 10px',
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderHairline}`,
                    borderRadius: '4px',
                    color: tokens.textPrimary,
                    fontSize: '11px',
                    fontFamily: tokens.fontMono,
                    boxSizing: 'border-box',
                    resize: 'vertical',
                  }}
                />
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                style={{
                  padding: '6px 12px',
                  backgroundColor: 'transparent',
                  border: `1px solid ${tokens.borderHairline}`,
                  color: tokens.textSecondary,
                  borderRadius: '4px',
                  fontSize: '11px',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                id="btn-confirm-create-node"
                onClick={handleCreateSubmit}
                style={{
                  padding: '6px 14px',
                  backgroundColor: tokens.accentBrass,
                  border: 'none',
                  color: '#101214',
                  fontWeight: 600,
                  borderRadius: '4px',
                  fontSize: '11px',
                  cursor: 'pointer',
                }}
              >
                Create Node
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: MOVE WORKSPACE NODE ── */}
      {isMoveModalOpen && movingNode && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100,
          }}
        >
          <div
            style={{
              width: '440px',
              backgroundColor: tokens.bgSurface,
              border: `1px solid ${tokens.borderHairline}`,
              borderRadius: '8px',
              padding: '20px',
              boxShadow: tokens.shadowFlap,
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <h3 style={{ margin: 0, fontSize: '14px', color: tokens.textPrimary, fontFamily: tokens.fontSans }}>
              Move "{movingNode.title}"
            </h3>
            <p style={{ margin: 0, fontSize: '11.5px', color: tokens.textSecondary, lineHeight: 1.4 }}>
              Select target parent folder in the {movingNode.collection} collection. Cycles and moving beneath descendants are automatically prevented.
            </p>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.textMuted, marginBottom: '4px' }}>
                New Parent Folder:
              </label>
              <select
                value={targetParentId ?? ''}
                onChange={(e) => setTargetParentId(e.target.value ? e.target.value : null)}
                style={{
                  width: '100%',
                  padding: '6px',
                  backgroundColor: tokens.bgElevated,
                  border: `1px solid ${tokens.borderHairline}`,
                  color: tokens.textPrimary,
                  borderRadius: '4px',
                  fontSize: '11px',
                  fontFamily: tokens.fontMono,
                }}
              >
                <option value="">(Root / No Parent)</option>
                {availableParents.map((p) => (
                  <option key={p.id} value={p.id}>
                    📁 {p.title}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
              <button
                onClick={() => setIsMoveModalOpen(false)}
                style={{
                  padding: '6px 12px',
                  backgroundColor: 'transparent',
                  border: `1px solid ${tokens.borderHairline}`,
                  color: tokens.textSecondary,
                  borderRadius: '4px',
                  fontSize: '11px',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                id="btn-confirm-move-node"
                onClick={handleMoveSubmit}
                style={{
                  padding: '6px 14px',
                  backgroundColor: tokens.accentBrass,
                  border: 'none',
                  color: '#101214',
                  fontWeight: 600,
                  borderRadius: '4px',
                  fontSize: '11px',
                  cursor: 'pointer',
                }}
              >
                Move Node
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: RELINK FILE REFERENCE (Priority D) ── */}
      {isRelinkModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100,
          }}
        >
          <div
            style={{
              width: '460px',
              backgroundColor: tokens.bgSurface,
              border: `1px solid ${tokens.borderHairline}`,
              borderRadius: '8px',
              padding: '20px',
              boxShadow: tokens.shadowFlap,
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <h3 style={{ margin: 0, fontSize: '14px', color: tokens.textPrimary, fontFamily: tokens.fontSans }}>
              Relink File Reference
            </h3>
            <p style={{ margin: 0, fontSize: '11.5px', color: tokens.textSecondary, lineHeight: 1.4 }}>
              Enter the new local absolute path for this file or folder. GRAVITAS validates existence safely without altering host files.
            </p>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.textMuted, marginBottom: '4px' }}>
                New Local Path:
              </label>
              <input
                id="input-relink-path"
                type="text"
                value={relinkNewPath}
                onChange={(e) => setRelinkNewPath(e.target.value)}
                placeholder="C:\Users\...\new_location.pdf"
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  backgroundColor: tokens.bgElevated,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '4px',
                  color: tokens.textPrimary,
                  fontSize: '11px',
                  fontFamily: tokens.fontMono,
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
              <button
                onClick={() => setIsRelinkModalOpen(false)}
                style={{
                  padding: '6px 12px',
                  backgroundColor: 'transparent',
                  border: `1px solid ${tokens.borderHairline}`,
                  color: tokens.textSecondary,
                  borderRadius: '4px',
                  fontSize: '11px',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                id="btn-confirm-relink"
                onClick={handleRelinkSubmit}
                style={{
                  padding: '6px 14px',
                  backgroundColor: tokens.accentBrass,
                  border: 'none',
                  color: '#101214',
                  fontWeight: 600,
                  borderRadius: '4px',
                  fontSize: '11px',
                  cursor: 'pointer',
                }}
              >
                Relink Reference
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: SAFE DELETE CONFIRMATION ── */}
      {isDeleteModalOpen && nodeToDelete && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100,
          }}
        >
          <div
            style={{
              width: '440px',
              backgroundColor: tokens.bgSurface,
              border: '1px solid #E06C75',
              borderRadius: '8px',
              padding: '20px',
              boxShadow: tokens.shadowFlap,
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <h3 style={{ margin: 0, fontSize: '14px', color: '#E06C75', fontFamily: tokens.fontSans }}>
              ⚠️ Confirm Destructive Deletion
            </h3>
            <p style={{ margin: 0, fontSize: '12px', color: tokens.textPrimary, lineHeight: 1.5 }}>
              Are you sure you want to delete <strong>"{nodeToDelete.title}"</strong> and its dependent database records?
            </p>
            <div
              style={{
                padding: '8px 12px',
                backgroundColor: 'rgba(86, 182, 194, 0.1)',
                border: '1px solid rgba(86, 182, 194, 0.3)',
                borderRadius: '4px',
                fontSize: '11px',
                color: tokens.accentTelemetry,
                lineHeight: 1.4,
              }}
            >
              🛡️ <strong>Safety Guarantee</strong>: Deleting this database item will remove its entry from GRAVITAS library storage, but will <strong>NEVER</strong> delete or modify any files on your host computer filesystem.
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
              <button
                onClick={() => setIsDeleteModalOpen(false)}
                style={{
                  padding: '6px 12px',
                  backgroundColor: 'transparent',
                  border: `1px solid ${tokens.borderHairline}`,
                  color: tokens.textSecondary,
                  borderRadius: '4px',
                  fontSize: '11px',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                id="btn-confirm-delete-node"
                onClick={handleDeleteSubmit}
                style={{
                  padding: '6px 14px',
                  backgroundColor: '#E06C75',
                  border: 'none',
                  color: '#FFFFFF',
                  fontWeight: 600,
                  borderRadius: '4px',
                  fontSize: '11px',
                  cursor: 'pointer',
                }}
              >
                Confirm Delete (Database Only)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── TOAST STATUS MESSAGE ── */}
      {statusMessage && (
        <div
          id="workspace-status-toast"
          style={{
            position: 'fixed',
            bottom: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '8px 16px',
            backgroundColor: tokens.bgElevated,
            border: `1px solid ${tokens.accentBrass}`,
            borderRadius: '6px',
            boxShadow: tokens.shadowFlap,
            fontSize: '11px',
            fontFamily: tokens.fontMono,
            color: tokens.textPrimary,
            zIndex: 120,
          }}
        >
          {statusMessage}
        </div>
      )}
    </div>
  )
}
