import type { EdgeComponent, NodeComponent } from '@vue-flow/core'
import { markRaw } from 'vue'
import { DIVIDER_TYPE, FRAME_TYPE, NODE_TYPE, TEXT_TYPE } from '@/features/diagram/model/canvas'
import DiagramDivider from './DiagramDivider.vue'
import DiagramEdge from './DiagramEdge.vue'
import DiagramFrame from './DiagramFrame.vue'
import DiagramNode from './DiagramNode.vue'
import DiagramText from './DiagramText.vue'

// What draws each kind of Node and every Edge, wherever a Diagram is shown.
// The casts: each component declares only the props it uses.
export const nodeTypes = {
  [NODE_TYPE]: markRaw(DiagramNode) as unknown as NodeComponent,
  [FRAME_TYPE]: markRaw(DiagramFrame) as unknown as NodeComponent,
  [TEXT_TYPE]: markRaw(DiagramText) as unknown as NodeComponent,
  [DIVIDER_TYPE]: markRaw(DiagramDivider) as unknown as NodeComponent,
}
// Every Edge is drawn by ours; `default` is the type of an Edge that names none, so nothing is stored.
export const edgeTypes = { default: markRaw(DiagramEdge) as unknown as EdgeComponent }
