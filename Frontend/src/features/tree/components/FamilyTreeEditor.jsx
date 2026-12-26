import { EditorWorkspace } from "./FamilyTreeEditorParts/EditorWorkspace.jsx";
import VoiceRecorder from "../../voice/components/VoiceRecorder";
import { createPortal } from "react-dom";
import { mobileViewportStyle } from "../model/mobileViewport.js";
import { useTreeEditorData } from "../hooks/useTreeEditorData.js";
import { useTreeEditorView, useCloseMobilePanel } from "../hooks/useTreeEditorView.js";
import { useTreeLayout } from "../hooks/useTreeLayout.js";
import { useEditorScene } from "../hooks/useEditorScene.js";
import { useTreeNavigation } from "../hooks/useTreeNavigation.js";
import { useTreeAudit } from "../hooks/useTreeAudit.js";
import { useTreeExport } from "../hooks/useTreeExport.js";
import { useTreePersonActions } from "../hooks/useTreePersonActions.js";
import { useTreeDialogs } from "../hooks/useTreeDialogs.js";
import { useTreeRelations } from "../hooks/useTreeRelations.js";
import { useMissingInfo } from "../hooks/useMissingInfo.js";
import { useTreeCreatePerson } from "../hooks/useTreeCreatePerson.js";
import { useGenealogyAi } from "../hooks/useGenealogyAi.js";
import { useTreeTitle } from "../hooks/useTreeTitle.js";
import { useTreeCardDrag } from "../hooks/useTreeCardDrag.js";
import { useEditorFit } from "../hooks/useEditorFit.js";
import { useEditorLayers } from "../hooks/useEditorLayers.js";
import { useEditorRevisionWatch } from "../hooks/useTreeRevisionWatch.js";
import { buildToolbarActions } from "./EditorToolbarActions.jsx";
import { EditorDialogs } from "./FamilyTreeEditorParts/EditorDialogs.jsx";
import "./FamilyTreeEditor.css";
import "./FamilyTreeEditor.v2.css";
import "../styles/TreeCard.css";
import "../styles/TreeCardExtras.css";
import "../styles/TreeLines.css";

export default function FamilyTreeEditor(props) {
  const view = useTreeEditorView(props.initialDisplayMode);
  const editor = useTreeEditorData(props);
  const dialogs = useTreeDialogs(editor);
  const layout = useTreeLayout(editor, view);
  const scene = useEditorScene(editor, layout);
  const navigation = useTreeNavigation(editor, view, scene);
  const audit = useTreeAudit(editor);
  const ai = useGenealogyAi(editor, view);
  useCloseMobilePanel(editor, view, dialogs, ai);

  const person = useTreePersonActions(editor, scene);
  const missing = useMissingInfo(editor, view, person);
  const creation = useTreeCreatePerson(editor, view, dialogs);
  const relations = useTreeRelations(editor, dialogs);
  const exporting = useTreeExport(editor, view, layout, scene);
  const title = useTreeTitle(editor, view, layout);
  const drag = useTreeCardDrag(editor, view, scene, layout, dialogs, relations);
  const fit = useEditorFit(editor, view, scene, layout, title, drag);
  const revisionWatch = useEditorRevisionWatch(props, { editor, dialogs, layout, person, drag });
  const layers = useEditorLayers({ editor, view, layout, scene, drag, navigation, person, creation, audit });
  const toolbar = buildToolbarActions({ editor, scene, fit, layout, title, drag, creation, exporting, audit, ai, dialogs, navigation, missing });

  const { treeFullscreen, isTreeMobile } = view;
  const { treeStyle } = layout;
  const treeEditorShell = (
    <section className={`fte-shell fte2 ${treeFullscreen ? "is-fullscreen" : ""} ${isTreeMobile ? "is-mobile" : ""}`} data-tree-theme={treeStyle.theme}
      style={isTreeMobile ? mobileViewportStyle : undefined}>
      <EditorWorkspace
        editor={editor} view={view} layout={layout} scene={scene} title={title} drag={drag} dialogs={dialogs}
        layers={layers} creation={creation} audit={audit} navigation={navigation} fit={fit} toolbar={toolbar} missing={missing} revisionWatch={revisionWatch}
      />
      <EditorDialogs
        editor={editor} scene={scene} layout={layout} navigation={navigation} dialogs={dialogs} person={person}
        creation={creation} relations={relations} audit={audit} ai={ai} exporting={exporting} missing={missing} VoiceRecorder={VoiceRecorder}
      />
    </section>
  );

  return treeFullscreen ? createPortal(treeEditorShell, document.body) : treeEditorShell;
}
