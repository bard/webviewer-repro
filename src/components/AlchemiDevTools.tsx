import {Bug, Copy, X} from 'lucide-react'
import {useCallback, useEffect, useState} from 'react'

import DocumentViewer from './DocumentViewer'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {Switch} from '@/components/ui/switch'
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs'
import {Textarea} from '@/components/ui/textarea'

export function AlchemiDevTools() {
  const [devToolsEnabled, setDevToolsEnabled] = useState(false)
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => {
    const devTools = localStorage.getItem('alchemi-devtools')
    if (devTools === '1' || window.location.hostname === 'localhost') {
      setDevToolsEnabled(true)
    }
  }, [])

  if (!devToolsEnabled) {
    return null
  }

  if (isOpen) {
    return <DevToolsOverlay onClose={() => setIsOpen(false)} />
  }

  return (
    <Button
      size="icon"
      className="fixed bottom-4 right-4 z-50"
      onClick={() => setIsOpen(true)}>
      <Bug className="h-4 w-4" />
    </Button>
  )
}

interface DevToolsOverlayProps {
  onClose: () => void
}

function DevToolsOverlay({onClose}: DevToolsOverlayProps) {
  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 h-1/2 border-t bg-background shadow-lg">
      <div className="relative h-full">
        <Button
          variant="ghost"
          size="icon"
          className="absolute right-0 top-0 z-10"
          onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
        <Tabs defaultValue="document-tools" className="h-full flex flex-col">
          <TabsList className="border-b w-full pr-12 pl-2">
            <TabsTrigger value="document-tools">Document Tools</TabsTrigger>
            <TabsTrigger value="report">Issue Report</TabsTrigger>
          </TabsList>
          <TabsContent value="document-tools" className="p-2 flex-grow min-h-0">
            <DocumentToolsPanel />
          </TabsContent>
          <TabsContent
            value="report"
            className="p-2 flex-grow relative min-h-0">
            <ReportPanel />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

function ReportPanel() {
  const [copied, setCopied] = useState(false)
  const debugInfo = `URL: ${window.location.href}\nCUSTOMER_ID: ${import.meta.env.VITE_CUSTOMER_ID}`

  const copyToClipboard = useCallback(() => {
    navigator.clipboard.writeText(debugInfo).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }, [debugInfo])

  return (
    <div className="flex h-full flex-col gap-2">
      <p className="text-sm text-muted-foreground">
        Copy this information and include it in your bug report.
      </p>
      <Textarea
        readOnly
        value={debugInfo}
        className="flex-grow font-mono text-sm"
      />
      <Button onClick={copyToClipboard} className="w-full">
        <Copy className="mr-2 h-4 w-4" />
        {copied ? 'Copied!' : 'Copy Debug Info'}
      </Button>
    </div>
  )
}

function DocumentToolsPanel() {
  const [file, setFile] = useState<File | null>(null)
  const [forceRemountCounter, setForceRemountCounter] = useState(0)
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const [useWebviewerServer, setUseWebviewerServer] = useState(false)

  useEffect(() => {
    return () => {
      if (blobUrl) {
        window.URL.revokeObjectURL(blobUrl)
      }
    }
  }, [blobUrl])

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0]
    if (selectedFile) {
      setForceRemountCounter((counter) => counter + 1)
      setFile(selectedFile)
      setBlobUrl(window.URL.createObjectURL(selectedFile))
    } else {
      setFile(null)
      setBlobUrl(null)
    }
  }

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex w-full items-center space-x-2">
        <Input type="file" onChange={handleFileChange} />
        <div className="flex items-center space-x-2">
          <Switch
            id="webviewer-server-switch"
            checked={useWebviewerServer}
            onCheckedChange={setUseWebviewerServer}
          />
          <Label htmlFor="webviewer-server-switch">Server</Label>
        </div>
      </div>
      <div className="grow w-full overflow-hidden">
        {blobUrl && file ? (
          <DocumentViewer
            onDocumentClicked={(e) => {
              console.log(e)
            }}
            key={forceRemountCounter}
            url={blobUrl}
            name={file.name}
            __temporaryUseWebviewerServer={useWebviewerServer}
          />
        ) : (
          <div className="flex h-full items-center justify-center rounded-lg border border-dashed text-muted-foreground">
            <p>Select a file to view it.</p>
          </div>
        )}
      </div>
    </div>
  )
}
