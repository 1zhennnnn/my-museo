import {DoorSign} from './DoorSign';
import {postcardDesk as desk} from './petalHall';

export function PostcardDesk(){
  return <group name="手帳工作台" userData={{postcard:true}} position={[desk.x,0,desk.z]} rotation={[0,desk.yaw,0]}>
    {[-.78,.78].flatMap(x=>[-.33,.33].map(z=>
      <group key={x+','+z} position={[x,0,z]}>
        <mesh position={[0,.43,0]}><cylinderGeometry args={[.067,.042,.83,12]}/><meshStandardMaterial color="#784f3e"/></mesh>
        <mesh position={[0,.075,0]}><cylinderGeometry args={[.048,.05,.14,12]}/><meshStandardMaterial color="#c49a55" metalness={.56} roughness={.36}/></mesh>
      </group>))}
    <mesh position={[0,.865,0]}><boxGeometry args={[2,.12,.96]}/><meshStandardMaterial color="#815b48"/></mesh>
    <mesh position={[0,.929,0]}><boxGeometry args={[1.96,.016,.92]}/><meshStandardMaterial color="#e6c7a4"/></mesh>
    <mesh position={[-.24,.944,.04]}><boxGeometry args={[1.13,.012,.65]}/><meshStandardMaterial color="#6e7e6c"/></mesh>
    <mesh name="單張牛皮紙" position={[-.24,.953,.04]} rotation={[0,-.07,0]}>
      <boxGeometry args={[.39,.003,.52]}/><meshStandardMaterial color="#c9a575" roughness={.96}/>
    </mesh>
    <mesh position={[.55,.987,.12]}><cylinderGeometry args={[.078,.082,.096,20]}/><meshStandardMaterial color="#8e5946"/></mesh>
    <mesh position={[.55,1.075,.12]}><sphereGeometry args={[.062,16,12]}/><meshStandardMaterial color="#654432"/></mesh>
    <group position={[-.78,.94,-.18]}>
      <mesh position={[0,.073,0]}><cylinderGeometry args={[.075,.060,.146,20]}/><meshStandardMaterial color="#748971"/></mesh>
      {[-.22,0,.2].map((r,i)=><mesh key={r} rotation={[.08*i,0,r]} position={[(i-1)*.026,.19,0]}>
        <cylinderGeometry args={[.009,.009,.17,8]}/><meshStandardMaterial color={['#a26b55','#b09a69','#6c776a'][i]}/></mesh>)}
    </group>
    <group position={[0,1.112,-.34]} rotation={[-.12,0,0]}>
      <mesh><boxGeometry args={[1.24,.35,.045]}/><meshStandardMaterial color="#c4a878"/></mesh>
      <mesh position={[0,0,.024]}><boxGeometry args={[1.195,.31,.009]}/><meshStandardMaterial color="#3f554e"/></mesh>
      <DoorSign text="手帳工作台" position={[0,0,.031]} width={.91} light/>
    </group>
  </group>;
}
