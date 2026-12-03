param([int]$TargetPid,[string]$FramePath)
$ErrorActionPreference='Stop'
[Console]::InputEncoding=[Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Drawing,UIAutomationClient,UIAutomationTypes
Add-Type -ReferencedAssemblies System.Drawing @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Threading;

public static class MomentsWindow {
  delegate bool EnumProc(IntPtr window, IntPtr parameter);
  [StructLayout(LayoutKind.Sequential)] public struct Rect {public int L,T,R,B;}
  [StructLayout(LayoutKind.Sequential)] struct Point {public int X,Y;}
  [StructLayout(LayoutKind.Sequential)] struct Message {public IntPtr Window;public uint Id;public UIntPtr WParam;public IntPtr LParam;public uint Time;public Point Position;public uint Private;}
  [StructLayout(LayoutKind.Sequential)] struct GuiInfo {public uint Size,Flags;public IntPtr Active,Focus,Capture,Menu,Move,Caret;public Rect CaretRect;}
  [StructLayout(LayoutKind.Sequential)] struct Key {public ushort Vk,Scan; public uint Flags,Time; public UIntPtr Extra;}
  [StructLayout(LayoutKind.Sequential)] struct Mouse {public int X,Y;public uint Data,Flags,Time;public UIntPtr Extra;}
  [StructLayout(LayoutKind.Explicit)] struct InputData {[FieldOffset(0)] public Key Key; [FieldOffset(0)] public Mouse Mouse;}
  [StructLayout(LayoutKind.Sequential)] struct Input {public uint Type;public InputData Data;}
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc callback,IntPtr parameter);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
  [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr window);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window,out Rect rect);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr window,uint attribute,out Rect rect,int size);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window,out uint process);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr window,StringBuilder name,int size);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr window,StringBuilder name,int size);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint first,uint second,bool attach);
  [DllImport("user32.dll")] static extern bool PeekMessage(out Message message,IntPtr window,uint first,uint last,uint remove);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr window,uint flag);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr window,uint flag);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point point);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x,int y);
  [DllImport("user32.dll")] static extern uint SendInput(uint count,Input[] input,int size);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
  [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint thread,ref GuiInfo info);
  [DllImport("user32.dll")] static extern bool IsChild(IntPtr parent,IntPtr child);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr window,uint message,UIntPtr size,StringBuilder text,uint flags,uint timeout,out UIntPtr result);
  public static void Init(){SetThreadDpiAwarenessContext(new IntPtr(-4));}
  static bool InProcess(IntPtr window,uint process) {uint actual;return window!=IntPtr.Zero && GetWindowThreadProcessId(window,out actual)!=0 && actual==process;}
  static string Label(IntPtr window,bool className) {
    var text=new StringBuilder(256);
    if(className)GetClassName(window,text,text.Capacity);
    else GetWindowText(window,text,text.Capacity);
    return text.ToString();
  }
  public static IntPtr Find(uint process,string name) {
    var matches=new List<IntPtr>();
    EnumWindows((h,_)=>{if(InProcess(h,process)&&IsWindowVisible(h)&&!IsIconic(h)&&Label(h,false)==name)matches.Add(h);return true;},IntPtr.Zero);
    return matches.Count==1?matches[0]:IntPtr.Zero;
  }
  public static IntPtr FindProfile(IntPtr owner,uint process){
    var parent=Bounds(owner,process);
    var matches=new List<IntPtr>();
    foreach(int offset in new[]{542,190}){
      var h=GetAncestor(WindowFromPoint(new Point{X=parent.L+offset,Y=parent.T+400}),2);
      if(h==owner||!InProcess(h,process)||!IsWindowVisible(h)||matches.Contains(h))continue;
      var r=Bounds(h,process);
      int w=r.R-r.L,height=r.B-r.T;
      bool right=r.L-parent.L>=385&&r.L-parent.L<=462;
      bool left=r.L-parent.L>=45&&r.L-parent.L<=143;
      if(w>=274&&w<=331&&height>=264&&height<=322&&(right||left)&&
        r.T-parent.T>=224&&r.T-parent.T<=301)matches.Add(h);
    }
    return matches.Count==1?matches[0]:IntPtr.Zero;
  }
  static bool OwnedBy(IntPtr window,IntPtr owner){
    for(int i=0;i<8 && window!=IntPtr.Zero;i++,window=GetWindow(window,4))if(window==owner)return true;
    return false;
  }
  public static IntPtr FileDialog(IntPtr owner,uint process){
    var current=GetForegroundWindow();
    if(!InProcess(current,process)||!OwnedBy(current,owner)||Label(current,true)!="#32770")
      throw new InvalidOperationException("file-dialog-not-confirmed");
    return current;
  }
  static Rect Bounds(IntPtr window,uint process) {
    Rect rect;
    if(!InProcess(window,process)||!IsWindowVisible(window)||IsIconic(window)||!GetWindowRect(window,out rect))
      throw new InvalidOperationException("window-unavailable");
    Rect visible;
    if(DwmGetWindowAttribute(window,9,out visible,Marshal.SizeOf(typeof(Rect)))==0&&visible.R>visible.L&&visible.B>visible.T)
      return visible;
    return rect;
  }
  public static void Focus(IntPtr window,uint process) {
    Bounds(window,process);
    if(GetForegroundWindow()==window)return;
    KeyboardIdle();
    Message message;PeekMessage(out message,IntPtr.Zero,0,0,0);
    uint unused,current=GetCurrentThreadId();
    uint foreground=GetWindowThreadProcessId(GetForegroundWindow(),out unused);
    uint target=GetWindowThreadProcessId(window,out unused);
    bool attachedForeground=false,attachedTarget=false;
    try{
      if(foreground!=0&&foreground!=current)attachedForeground=AttachThreadInput(current,foreground,true);
      if(target!=0&&target!=current&&target!=foreground)attachedTarget=AttachThreadInput(current,target,true);
      SetForegroundWindow(window);
    }finally{
      if(attachedTarget)AttachThreadInput(current,target,false);
      if(attachedForeground)AttachThreadInput(current,foreground,false);
    }
    for(int i=0;i<16;i++){
      if(GetForegroundWindow()==window)return;
      Thread.Sleep(50);
    }
    throw new InvalidOperationException("window-not-foreground");
  }
  static void Hit(IntPtr window,uint process,Rect rect,int x,int y,bool allowOwned) {
    var foreground=GetForegroundWindow();
    if(x<0||y<0||x>=rect.R-rect.L||y>=rect.B-rect.T||
       (foreground!=window&&!(allowOwned&&InProcess(foreground,process)&&OwnedBy(foreground,window))))
      throw new InvalidOperationException("window-focus-changed");
    var hit=GetAncestor(WindowFromPoint(new Point{X=rect.L+x,Y=rect.T+y}),2);
    if(hit!=window&&!(allowOwned&&InProcess(hit,process)&&OwnedBy(hit,window)))
      throw new InvalidOperationException("window-obscured");
  }
  public static string Frame(IntPtr window,uint process,int left,int top,int width,int height,string file,bool allowOwned) {
    var rect=Bounds(window,process);
    if(width<=0||height<=0||width>1750||height>1100)throw new InvalidOperationException("frame-size-unsupported");
    Hit(window,process,rect,left,top,allowOwned);Hit(window,process,rect,left+width-1,top,allowOwned);
    Hit(window,process,rect,left,top+height-1,allowOwned);Hit(window,process,rect,left+width-1,top+height-1,allowOwned);
    Hit(window,process,rect,left+width/2,top+height/2,allowOwned);
    return Capture(rect.L+left,rect.T+top,width,height,file);
  }
  static string Capture(int left,int top,int width,int height,string file) {
    using(var image=new Bitmap(width,height,PixelFormat.Format24bppRgb))
    using(var g=Graphics.FromImage(image))
    using(var bytes=new MemoryStream())
    using(var hash=SHA256.Create()){
      g.CopyFromScreen(left,top,0,0,image.Size,CopyPixelOperation.SourceCopy);
      image.Save(bytes,ImageFormat.Png);
      var data=bytes.ToArray();
      if(!String.IsNullOrEmpty(file))File.WriteAllBytes(file,data);
      return Convert.ToBase64String(hash.ComputeHash(data));
    }
  }
  static Rect ProfileBounds(IntPtr owner,IntPtr popup,uint process){
    var target=FindProfile(owner,process);
    var foreground=GetForegroundWindow();
    if(target!=popup||target==IntPtr.Zero||(foreground!=owner&&foreground!=popup))
      throw new InvalidOperationException("profile-window-changed");
    var r=Bounds(popup,process);
    r.L-=Math.Max(0,(328-(r.R-r.L))/2);
    r.T-=Math.Max(0,(319-(r.B-r.T))/2);
    return r;
  }
  static void ProfileHit(IntPtr popup,int x,int y){
    if(GetAncestor(WindowFromPoint(new Point{X=x,Y=y}),2)!=popup)
      throw new InvalidOperationException("profile-window-obscured");
  }
  public static string ProfileFrame(IntPtr owner,IntPtr popup,uint process,string file){
    var r=ProfileBounds(owner,popup,process);
    ProfileHit(popup,r.L+47,r.T+139);
    ProfileHit(popup,r.L+94,r.T+153);
    return Capture(r.L+42,r.T+133,58,25,file);
  }
  public static void OpenProfileAlbum(IntPtr owner,IntPtr popup,uint process){
    var r=ProfileBounds(owner,popup,process);
    int x=r.L+142,y=r.T+155;
    KeyboardIdle();
    ProfileHit(popup,x,y);
    if(!SetCursorPos(x,y))throw new InvalidOperationException("cursor-not-set");
    ProfileHit(popup,x,y);
    Send(new[]{new Input{Data=new InputData{Mouse=new Mouse{Flags=2}}},
      new Input{Data=new InputData{Mouse=new Mouse{Flags=4}}}});
  }
  public static void Scroll(IntPtr window,uint process,int amount){
    var r=Bounds(window,process);
    KeyboardIdle();
    Hit(window,process,r,420,455,false);
    if(!SetCursorPos(r.L+420,r.T+455))throw new InvalidOperationException("cursor-not-set");
    Hit(window,process,r,420,455,false);
    Send(new[]{new Input{Data=new InputData{Mouse=new Mouse{Flags=0x800,Data=unchecked((uint)amount)}}}});
  }
  public static Rect Size(IntPtr window,uint process){return Bounds(window,process);}
  static void Send(Input[] events) {
    if(SendInput((uint)events.Length,events,Marshal.SizeOf(typeof(Input)))!=(uint)events.Length)
      throw new InvalidOperationException("input-incomplete");
  }
  static void KeyboardIdle(){
    foreach(int key in new[]{1,2,0x10,0x11,0x12,0x5b,0x5c})
      if(GetAsyncKeyState(key)<0)throw new InvalidOperationException("user-input-active");
  }
  public static void Click(IntPtr window,uint process,int x,int y,bool right,bool allowOwned){
    var rect=Bounds(window,process);
    KeyboardIdle();
    Hit(window,process,rect,x,y,allowOwned);
    if(!SetCursorPos(rect.L+x,rect.T+y))throw new InvalidOperationException("cursor-not-set");
    Hit(window,process,rect,x,y,allowOwned);
    Send(new[]{new Input{Data=new InputData{Mouse=new Mouse{Flags=right?8u:2u}}},
      new Input{Data=new InputData{Mouse=new Mouse{Flags=right?16u:4u}}}});
  }
  public static void Type(IntPtr window,uint process,string value) {
    Bounds(window,process);
    if(GetForegroundWindow()!=window)throw new InvalidOperationException("window-focus-changed");
    if(value.Length==0||value.Length>1500)throw new InvalidOperationException("text-size-unsupported");
    KeyboardIdle();
    var events=new Input[value.Length*2];
    for(int i=0;i<value.Length;i++){
      events[i*2]=new Input{Type=1,Data=new InputData{Key=new Key{Scan=value[i],Flags=4}}};
      events[i*2+1]=new Input{Type=1,Data=new InputData{Key=new Key{Scan=value[i],Flags=6}}};
    }
    if(GetForegroundWindow()!=window)throw new InvalidOperationException("window-focus-changed");
    Send(events);
  }
  public static bool EditFocused(IntPtr edit){
    var info=new GuiInfo{Size=(uint)Marshal.SizeOf(typeof(GuiInfo))};
    return edit!=IntPtr.Zero&&GetGUIThreadInfo(0,ref info)&&(info.Focus==edit||IsChild(edit,info.Focus));
  }
  public static string EditText(IntPtr edit){
    if(edit==IntPtr.Zero)return null;
    var text=new StringBuilder(32768);UIntPtr size;
    return SendMessageTimeout(edit,0x000D,(UIntPtr)text.Capacity,text,2,250,out size)==IntPtr.Zero?null:text.ToString();
  }
  public static void SelectAll(){
    KeyboardIdle();
    Send(new[]{new Input{Type=1,Data=new InputData{Key=new Key{Vk=0x11}}},
      new Input{Type=1,Data=new InputData{Key=new Key{Vk=0x41}}},
      new Input{Type=1,Data=new InputData{Key=new Key{Vk=0x41,Flags=2}}},
      new Input{Type=1,Data=new InputData{Key=new Key{Vk=0x11,Flags=2}}}});
  }
  public static void InvokeOpen(IntPtr dialog,IntPtr button,uint process){
    Rect r=Bounds(dialog,process),b;
    if(!InProcess(button,process)||!IsChild(dialog,button)||!IsWindowEnabled(button)||!IsWindowVisible(button)||
       Label(button,true)!="Button"||!GetWindowRect(button,out b))
      throw new InvalidOperationException("file-open-control-unverified");
    Click(dialog,process,(b.L+b.R)/2-r.L,(b.T+b.B)/2-r.T,false,false);
  }
}
'@

[MomentsWindow]::Init()
[Console]::WriteLine('{"ready":true}')
function Get-Control($root,$property,$value){
  $condition=[Windows.Automation.PropertyCondition]::new($property,$value)
  $items=$root.FindAll([Windows.Automation.TreeScope]::Descendants,$condition)
  if($items.Count -ne 1){throw 'file-dialog-control-not-unique'}
  return $items.Item(0)
}
while($null -ne ($line=[Console]::ReadLine())){
  $submission=$null
  try {
    $req=ConvertFrom-Json $line
    $handle=[IntPtr]([long]$req.handle)
    $result=$null
    switch -CaseSensitive ([string]$req.action){
      'find' { $result=[string][MomentsWindow]::Find($TargetPid,[string]$req.title) }
      'focus' { [MomentsWindow]::Focus($handle,$TargetPid) }
      'profile' { $result=[string][MomentsWindow]::FindProfile($handle,$TargetPid) }
      'profile-frame' { $result=[MomentsWindow]::ProfileFrame($handle,[IntPtr]([long]$req.popup),$TargetPid,$FramePath) }
      'profile-open-album' { [MomentsWindow]::OpenProfileAlbum($handle,[IntPtr]([long]$req.popup),$TargetPid) }
      'scroll' { [MomentsWindow]::Scroll($handle,$TargetPid,$req.amount) }
      'size' {
        $r=[MomentsWindow]::Size($handle,$TargetPid)
        $result=@{width=$r.R-$r.L;height=$r.B-$r.T}
      }
      'frame' {
        $result=[MomentsWindow]::Frame($handle,$TargetPid,$req.left,$req.top,$req.width,$req.height,$FramePath,$true)
      }
      'click' { [MomentsWindow]::Click($handle,$TargetPid,$req.x,$req.y,($req.right -eq $true),$true) }
      'type' { [MomentsWindow]::Type($handle,$TargetPid,[string]$req.text) }
      'select-file' {
        $dialog=[MomentsWindow]::FileDialog($handle,$TargetPid)
        $root=[Windows.Automation.AutomationElement]::FromHandle($dialog)
        $id=[Windows.Automation.AutomationElement]::AutomationIdProperty
        $class=[Windows.Automation.AutomationElement]::ClassNameProperty
        $condition=[Windows.Automation.PropertyCondition]::new($class,'Edit')
        $names=@($root.FindAll([Windows.Automation.TreeScope]::Descendants,$condition) | Where-Object {
          $parent=[Windows.Automation.TreeWalker]::ControlViewWalker.GetParent($_)
          -not $_.Current.IsOffscreen -and ($_.Current.AutomationId -eq '1148' -or $parent.Current.AutomationId -eq '1148')
        })
        if($names.Count -ne 1){throw 'file-name-control-unverified'}
        $name=$names[0]
        $open=Get-Control $root $id '1'
        $file=[string]$req.file
        $value=$null
        $set=$false
        if($name.TryGetCurrentPattern([Windows.Automation.ValuePattern]::Pattern,[ref]$value)){
          try{$value.SetValue($file);$set=($value.Current.Value -ceq $file)}catch{}
        }
        $edit=[IntPtr]$name.Current.NativeWindowHandle
        if(-not $set){
          $bounds=[MomentsWindow]::Size($dialog,$TargetPid)
          $field=$name.Current.BoundingRectangle
          if($field.Width -lt 110 -or $field.Height -lt 12){throw 'filename-edit-not-visible'}
          [MomentsWindow]::Click($dialog,$TargetPid,[int]($field.Left-$bounds.L+45),[int]($field.Top-$bounds.T+$field.Height/2),$false,$false)
          if(-not [MomentsWindow]::EditFocused($edit)){throw 'file-name-focus-unconfirmed'}
          [MomentsWindow]::SelectAll()
          [MomentsWindow]::Type($dialog,$TargetPid,$file)
          for($j=0;$j -lt 8 -and -not $set;$j++){
            Start-Sleep -Milliseconds 100
            $set=([MomentsWindow]::EditText($edit) -ceq $file)
          }
        }
        if(-not $set){throw 'file-path-not-confirmed'}
        if([MomentsWindow]::FileDialog($handle,$TargetPid) -ne $dialog){throw 'file-dialog-changed'}
        [MomentsWindow]::InvokeOpen($dialog,[IntPtr]$open.Current.NativeWindowHandle,$TargetPid)
      }
      'submit' {
        $submission=$false
        $signature=[MomentsWindow]::Frame($handle,$TargetPid,$req.left,$req.top,$req.width,$req.height,'',$false)
        if($signature -cne [string]$req.signature){throw 'editor-frame-changed'}
        $submission=$true
        [MomentsWindow]::Click($handle,$TargetPid,$req.x,$req.y,$false,$false)
      }
      default {throw 'unknown-action'}
    }
    $output=@{ok=$true;value=$result}
  }catch{
    $output=@{ok=$false;error=$_.Exception.GetBaseException().Message}
    if($null -ne $submission){$output.submissionAttempted=$submission}
  }
  [Console]::WriteLine((ConvertTo-Json -InputObject $output -Depth 4 -Compress))
}
