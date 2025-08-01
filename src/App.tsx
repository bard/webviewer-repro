import {useEffect, useState} from 'react'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {Switch} from '@/components/ui/switch'
import DocumentViewer from '@/components/DocumentViewer'

function App() {
  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 h-full border-t bg-background shadow-lg">
      <DocumentDebugPanel />
    </div>
  )
}

export default App

function DocumentDebugPanel() {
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
    <div className="flex h-full flex-col gap-2 p-4">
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
